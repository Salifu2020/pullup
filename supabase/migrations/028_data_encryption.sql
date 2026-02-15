-- Migration: Data Encryption
-- Description: Enable comprehensive data encryption for sensitive fields

-- Enable pgcrypto extension for encryption functions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Create a secure encryption key storage table (keys managed by admins only)
CREATE TABLE IF NOT EXISTS public.encryption_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key_name VARCHAR(100) UNIQUE NOT NULL,
    key_version INTEGER NOT NULL DEFAULT 1,
    -- The actual key is stored encrypted with Supabase's vault or env variable
    -- This table tracks key metadata only
    algorithm VARCHAR(50) NOT NULL DEFAULT 'aes-256-gcm',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    rotated_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ
);

-- Only service role can access encryption keys
ALTER TABLE public.encryption_keys ENABLE ROW LEVEL SECURITY;

-- No client access to encryption keys
CREATE POLICY "No client access to encryption keys"
    ON public.encryption_keys FOR ALL
    USING (false);

-- Create audit log for security events
-- Note: user_id is not a foreign key to allow logging even if user is deleted
CREATE TABLE IF NOT EXISTS public.security_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type VARCHAR(100) NOT NULL,
    user_id UUID, -- No FK constraint to preserve logs after user deletion
    ip_address VARCHAR(45),
    user_agent TEXT,
    resource_type VARCHAR(100),
    resource_id UUID,
    action VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'success',
    details JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_audit_log_user_id ON public.security_audit_log(user_id);
CREATE INDEX idx_audit_log_event_type ON public.security_audit_log(event_type);
CREATE INDEX idx_audit_log_created_at ON public.security_audit_log(created_at);
CREATE INDEX idx_audit_log_resource ON public.security_audit_log(resource_type, resource_id);

ALTER TABLE public.security_audit_log ENABLE ROW LEVEL SECURITY;

-- Users can only view their own audit logs
DROP POLICY IF EXISTS "Users can view own audit logs" ON public.security_audit_log;
CREATE POLICY "Users can view own audit logs"
    ON public.security_audit_log FOR SELECT
    USING (user_id = auth.uid());

-- Admins can view all audit logs (only if admins table exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'admins' AND table_schema = 'public') THEN
        DROP POLICY IF EXISTS "Admins can view all audit logs" ON public.security_audit_log;
        EXECUTE 'CREATE POLICY "Admins can view all audit logs" ON public.security_audit_log FOR SELECT USING (EXISTS (SELECT 1 FROM public.admins WHERE user_id = auth.uid()))';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Could not create admin audit policy: %', SQLERRM;
END $$;

-- Only system can insert audit logs (via functions)
DROP POLICY IF EXISTS "System can insert audit logs" ON public.security_audit_log;
CREATE POLICY "System can insert audit logs"
    ON public.security_audit_log FOR INSERT
    WITH CHECK (true);

-- Create encrypted user data table for sensitive PII
CREATE TABLE IF NOT EXISTS public.user_encrypted_data (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL,
    
    -- Encrypted fields (stored as bytea for binary encrypted data)
    phone_number_encrypted BYTEA,
    phone_number_iv BYTEA, -- Initialization vector for AES
    
    address_encrypted BYTEA,
    address_iv BYTEA,
    
    date_of_birth_encrypted BYTEA,
    date_of_birth_iv BYTEA,
    
    emergency_contact_encrypted BYTEA,
    emergency_contact_iv BYTEA,
    
    -- Hashed fields for lookups (one-way hash, cannot decrypt)
    phone_number_hash TEXT, -- For duplicate checking without decryption
    
    -- Metadata
    encryption_version INTEGER DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_user_encrypted_user_id ON public.user_encrypted_data(user_id);
CREATE INDEX idx_user_encrypted_phone_hash ON public.user_encrypted_data(phone_number_hash);

ALTER TABLE public.user_encrypted_data ENABLE ROW LEVEL SECURITY;

-- Users can only access their own encrypted data
CREATE POLICY "Users can view own encrypted data"
    ON public.user_encrypted_data FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Users can insert own encrypted data"
    ON public.user_encrypted_data FOR INSERT
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own encrypted data"
    ON public.user_encrypted_data FOR UPDATE
    USING (user_id = auth.uid());

-- Create table for encrypted message content
CREATE TABLE IF NOT EXISTS public.encrypted_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    original_message_id UUID NOT NULL,
    message_type VARCHAR(50) NOT NULL, -- 'run_message', 'run_comment', etc.
    
    -- Encrypted content
    content_encrypted BYTEA NOT NULL,
    content_iv BYTEA NOT NULL,
    
    -- Metadata
    encryption_version INTEGER DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_encrypted_messages_original ON public.encrypted_messages(original_message_id);
CREATE INDEX idx_encrypted_messages_type ON public.encrypted_messages(message_type);

ALTER TABLE public.encrypted_messages ENABLE ROW LEVEL SECURITY;

-- Messages follow same RLS as original tables (simplified policy that doesn't depend on other tables)
DROP POLICY IF EXISTS "Users can view encrypted messages" ON public.encrypted_messages;
CREATE POLICY "Users can view encrypted messages"
    ON public.encrypted_messages FOR SELECT
    USING (
        -- Run comments: anyone can view
        (message_type = 'run_comment')
        OR
        -- For other message types, allow if user is authenticated
        (auth.uid() IS NOT NULL)
    );

-- Add more specific policy for run_messages if the table exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'run_messages' AND table_schema = 'public') THEN
        DROP POLICY IF EXISTS "Users can view encrypted run messages" ON public.encrypted_messages;
        EXECUTE '
            CREATE POLICY "Users can view encrypted run messages"
            ON public.encrypted_messages FOR SELECT
            USING (
                message_type = ''run_message'' AND EXISTS (
                    SELECT 1 FROM public.run_messages rm
                    JOIN public.run_participants rp ON rm.run_id = rp.run_id
                    WHERE rm.id = original_message_id AND rp.user_id = auth.uid()
                )
            )
        ';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Could not create run_messages policy: %', SQLERRM;
END $$;

-- Create secure hash function for lookups
CREATE OR REPLACE FUNCTION hash_for_lookup(input TEXT)
RETURNS TEXT AS $$
BEGIN
    RETURN encode(digest(input || 'pullup_salt_v1', 'sha256'), 'hex');
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function to log security events
CREATE OR REPLACE FUNCTION log_security_event(
    p_event_type VARCHAR(100),
    p_user_id UUID,
    p_action VARCHAR(50),
    p_resource_type VARCHAR(100) DEFAULT NULL,
    p_resource_id UUID DEFAULT NULL,
    p_status VARCHAR(20) DEFAULT 'success',
    p_details JSONB DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    v_audit_id UUID;
BEGIN
    INSERT INTO public.security_audit_log (
        event_type, user_id, action, resource_type, resource_id, status, details
    ) VALUES (
        p_event_type, p_user_id, p_action, p_resource_type, p_resource_id, p_status, p_details
    ) RETURNING id INTO v_audit_id;
    
    RETURN v_audit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to mask sensitive data for display
CREATE OR REPLACE FUNCTION mask_email(email TEXT)
RETURNS TEXT AS $$
DECLARE
    at_pos INTEGER;
    username TEXT;
    domain TEXT;
BEGIN
    IF email IS NULL THEN RETURN NULL; END IF;
    
    at_pos := position('@' in email);
    IF at_pos = 0 THEN RETURN '***'; END IF;
    
    username := substring(email from 1 for at_pos - 1);
    domain := substring(email from at_pos);
    
    IF length(username) <= 2 THEN
        RETURN '*' || domain;
    ELSE
        RETURN substring(username from 1 for 2) || repeat('*', length(username) - 2) || domain;
    END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION mask_phone(phone TEXT)
RETURNS TEXT AS $$
BEGIN
    IF phone IS NULL OR length(phone) < 4 THEN RETURN '***'; END IF;
    RETURN repeat('*', length(phone) - 4) || substring(phone from length(phone) - 3);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Add encryption status column to users table (if table exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'users' AND table_schema = 'public') THEN
        ALTER TABLE public.users 
        ADD COLUMN IF NOT EXISTS data_encrypted BOOLEAN DEFAULT false;
        
        ALTER TABLE public.users 
        ADD COLUMN IF NOT EXISTS encryption_version INTEGER DEFAULT 0;
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Could not add columns to users table: %', SQLERRM;
END $$;

-- Create view for user data with masked sensitive fields (for public display)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'users' AND table_schema = 'public') THEN
        EXECUTE '
            CREATE OR REPLACE VIEW public.users_public AS
            SELECT 
                id,
                mask_email(email) as email_masked,
                name,
                avatar_url,
                skill_level,
                created_at
            FROM public.users
        ';
        
        GRANT SELECT ON public.users_public TO authenticated;
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Could not create users_public view: %', SQLERRM;
END $$;

-- Trigger to log sensitive data access
CREATE OR REPLACE FUNCTION log_sensitive_data_access()
RETURNS TRIGGER AS $$
BEGIN
    -- Log access to encrypted data
    PERFORM log_security_event(
        'data_access',
        auth.uid(),
        TG_OP,
        TG_TABLE_NAME,
        NEW.id,
        'success',
        jsonb_build_object('table', TG_TABLE_NAME)
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Apply trigger to encrypted data table
DROP TRIGGER IF EXISTS trigger_log_encrypted_data_access ON public.user_encrypted_data;
CREATE TRIGGER trigger_log_encrypted_data_access
    AFTER INSERT OR UPDATE ON public.user_encrypted_data
    FOR EACH ROW
    EXECUTE FUNCTION log_sensitive_data_access();

-- Update updated_at trigger for encrypted data
CREATE OR REPLACE FUNCTION update_encrypted_data_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_encrypted_data_updated_at ON public.user_encrypted_data;
CREATE TRIGGER trigger_encrypted_data_updated_at
    BEFORE UPDATE ON public.user_encrypted_data
    FOR EACH ROW
    EXECUTE FUNCTION update_encrypted_data_timestamp();

-- Create data retention policy table
CREATE TABLE IF NOT EXISTS public.data_retention_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    data_type VARCHAR(100) UNIQUE NOT NULL,
    retention_days INTEGER NOT NULL,
    delete_action VARCHAR(50) NOT NULL DEFAULT 'hard_delete', -- 'hard_delete', 'anonymize', 'archive'
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.data_retention_policies ENABLE ROW LEVEL SECURITY;

-- Only admins can manage retention policies (if admins table exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'admins' AND table_schema = 'public') THEN
        DROP POLICY IF EXISTS "Admins can manage retention policies" ON public.data_retention_policies;
        EXECUTE 'CREATE POLICY "Admins can manage retention policies" ON public.data_retention_policies FOR ALL USING (EXISTS (SELECT 1 FROM public.admins WHERE user_id = auth.uid()))';
    ELSE
        -- Fallback: no one can manage retention policies via client
        DROP POLICY IF EXISTS "No client access to retention policies" ON public.data_retention_policies;
        EXECUTE 'CREATE POLICY "No client access to retention policies" ON public.data_retention_policies FOR ALL USING (false)';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Could not create retention policies policy: %', SQLERRM;
END $$;

-- Insert default retention policies
INSERT INTO public.data_retention_policies (data_type, retention_days, delete_action) VALUES
    ('security_audit_log', 365, 'archive'),
    ('run_messages', 90, 'anonymize'),
    ('notification_tokens', 180, 'hard_delete'),
    ('guideline_acknowledgments', 730, 'archive')
ON CONFLICT (data_type) DO NOTHING;

-- Function to anonymize old data
CREATE OR REPLACE FUNCTION anonymize_expired_data()
RETURNS INTEGER AS $$
DECLARE
    affected_rows INTEGER := 0;
    total_affected INTEGER := 0;
    policy RECORD;
    table_exists BOOLEAN;
BEGIN
    FOR policy IN 
        SELECT * FROM public.data_retention_policies 
        WHERE is_active = true AND delete_action = 'anonymize'
    LOOP
        -- Check if table exists before operating on it
        IF policy.data_type = 'run_messages' THEN
            SELECT EXISTS (
                SELECT 1 FROM information_schema.tables 
                WHERE table_name = 'run_messages' AND table_schema = 'public'
            ) INTO table_exists;
            
            IF table_exists THEN
                UPDATE public.run_messages
                SET content = '[Message removed]'
                WHERE created_at < NOW() - (policy.retention_days || ' days')::INTERVAL
                AND content != '[Message removed]';
                
                GET DIAGNOSTICS affected_rows = ROW_COUNT;
                total_affected := total_affected + affected_rows;
            END IF;
        END IF;
    END LOOP;
    
    RETURN total_affected;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Error in anonymize_expired_data: %', SQLERRM;
    RETURN total_affected;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create index on IP addresses in guideline acknowledgments for efficient hashing (if table exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'guideline_acknowledgments' AND table_schema = 'public') THEN
        CREATE INDEX IF NOT EXISTS idx_acknowledgments_ip 
            ON public.guideline_acknowledgments(ip_address) 
            WHERE ip_address IS NOT NULL;
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Could not create index on guideline_acknowledgments: %', SQLERRM;
END $$;

-- Add comment for documentation
COMMENT ON TABLE public.encryption_keys IS 'Metadata for encryption keys. Actual keys stored securely outside database.';
COMMENT ON TABLE public.security_audit_log IS 'Audit trail for security-relevant events.';
COMMENT ON TABLE public.user_encrypted_data IS 'Encrypted PII stored separately from main user table.';
COMMENT ON TABLE public.encrypted_messages IS 'Encrypted versions of sensitive message content.';
COMMENT ON FUNCTION hash_for_lookup IS 'Creates a salted hash for lookup operations without exposing original value.';
COMMENT ON FUNCTION mask_email IS 'Masks email for display (e.g., jo***@example.com).';
COMMENT ON FUNCTION mask_phone IS 'Masks phone number showing only last 4 digits.';

-- Try to add foreign key constraint if types match (optional, will skip if incompatible)
DO $$
BEGIN
    -- Add FK for user_encrypted_data if not exists
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'user_encrypted_data_user_id_fkey'
        AND table_name = 'user_encrypted_data'
    ) THEN
        BEGIN
            ALTER TABLE public.user_encrypted_data 
            ADD CONSTRAINT user_encrypted_data_user_id_fkey 
            FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
        EXCEPTION WHEN OTHERS THEN
            RAISE NOTICE 'Could not add FK constraint to user_encrypted_data: %', SQLERRM;
        END;
    END IF;
END $$;

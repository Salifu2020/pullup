import { supabase } from './supabase';
import { RunTemplate, RecurrenceType } from '../types';

/**
 * Get all run templates
 */
export async function getRunTemplates(activeOnly: boolean = false): Promise<RunTemplate[]> {
  try {
    let query = supabase
      .from('run_templates')
      .select(`
        *,
        facility:facilities(*)
      `)
      .order('created_at', { ascending: false });

    if (activeOnly) {
      query = query.eq('active', true);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data || []) as RunTemplate[];
  } catch (error: any) {
    console.error('Error fetching run templates:', error);
    throw error;
  }
}

/**
 * Get a single run template by ID
 */
export async function getRunTemplate(templateId: string): Promise<RunTemplate | null> {
  try {
    const { data, error } = await supabase
      .from('run_templates')
      .select(`
        *,
        facility:facilities(*)
      `)
      .eq('id', templateId)
      .single();

    if (error) throw error;
    return data as RunTemplate | null;
  } catch (error: any) {
    console.error('Error fetching run template:', error);
    throw error;
  }
}

/**
 * Create a new run template
 */
export async function createRunTemplate(
  template: Omit<RunTemplate, 'id' | 'created_at' | 'updated_at' | 'facility'>
): Promise<RunTemplate> {
  try {
    const { data, error } = await supabase
      .from('run_templates')
      .insert({
        name: template.name,
        facility_id: template.facility_id,
        format: template.format,
        max_players: template.max_players,
        start_time: template.start_time,
        recurrence_type: template.recurrence_type,
        recurrence_days: template.recurrence_days || null,
        recurrence_day_of_month: template.recurrence_day_of_month || null,
        active: template.active,
        created_by: template.created_by,
      })
      .select(`
        *,
        facility:facilities(*)
      `)
      .single();

    if (error) throw error;
    return data as RunTemplate;
  } catch (error: any) {
    console.error('Error creating run template:', error);
    throw error;
  }
}

/**
 * Update a run template
 */
export async function updateRunTemplate(
  templateId: string,
  updates: Partial<Omit<RunTemplate, 'id' | 'created_at' | 'updated_at' | 'created_by' | 'facility'>>
): Promise<RunTemplate> {
  try {
    const { data, error } = await supabase
      .from('run_templates')
      .update(updates)
      .eq('id', templateId)
      .select(`
        *,
        facility:facilities(*)
      `)
      .single();

    if (error) throw error;
    return data as RunTemplate;
  } catch (error: any) {
    console.error('Error updating run template:', error);
    throw error;
  }
}

/**
 * Delete a run template
 */
export async function deleteRunTemplate(templateId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('run_templates')
      .delete()
      .eq('id', templateId);

    if (error) throw error;
    return true;
  } catch (error: any) {
    console.error('Error deleting run template:', error);
    throw error;
  }
}

/**
 * Generate runs from all active templates
 * This calls the database function to generate runs for the next 30 days
 */
export async function generateRunsFromTemplates(): Promise<number> {
  try {
    const { data, error } = await supabase.rpc('generate_runs_from_templates');
    if (error) throw error;
    return data || 0;
  } catch (error: any) {
    console.error('Error generating runs from templates:', error);
    throw error;
  }
}

/**
 * Cancel all runs from a template (set template to inactive and cancel future runs)
 */
export async function cancelTemplateSeries(templateId: string): Promise<boolean> {
  try {
    // Deactivate the template
    await updateRunTemplate(templateId, { active: false });

    // Cancel all future runs from this template
    const { error } = await supabase
      .from('runs')
      .update({ status: 'cancelled' })
      .eq('template_id', templateId)
      .gte('start_time', new Date().toISOString());

    if (error) throw error;
    return true;
  } catch (error: any) {
    console.error('Error cancelling template series:', error);
    throw error;
  }
}

/**
 * Get runs generated from a template
 */
export async function getTemplateRuns(templateId: string): Promise<any[]> {
  try {
    const { data, error } = await supabase
      .from('runs')
      .select(`
        *,
        facility:facilities(*)
      `)
      .eq('template_id', templateId)
      .order('start_time', { ascending: true });

    if (error) throw error;
    return data || [];
  } catch (error: any) {
    console.error('Error fetching template runs:', error);
    throw error;
  }
}

import {
  isRateLimited,
  getRemainingRequests,
  getResetTime,
  withRateLimit,
  checkRateLimit,
  RateLimitError,
  RATE_LIMITS,
} from '../../src/services/rateLimit';

describe('Rate Limiting Service', () => {
  beforeEach(() => {
    // Reset rate limit counters between tests
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('isRateLimited', () => {
    it('should allow requests under the limit', () => {
      const action = 'auth:login';
      const limit = RATE_LIMITS[action].maxRequests;

      for (let i = 0; i < limit - 1; i++) {
        expect(isRateLimited(action)).toBe(false);
      }
    });

    it('should block requests over the limit', () => {
      const action = 'auth:login';
      const limit = RATE_LIMITS[action].maxRequests;

      // Use up all requests
      for (let i = 0; i < limit; i++) {
        isRateLimited(action);
      }

      // Next request should be blocked
      expect(isRateLimited(action)).toBe(true);
    });

    it('should reset after the time window', () => {
      const action = 'auth:login';
      const limit = RATE_LIMITS[action].maxRequests;
      const windowMs = RATE_LIMITS[action].windowMs;

      // Use up all requests
      for (let i = 0; i < limit; i++) {
        isRateLimited(action);
      }

      expect(isRateLimited(action)).toBe(true);

      // Fast forward past the window
      jest.advanceTimersByTime(windowMs + 1);

      // Should be allowed again
      expect(isRateLimited(action)).toBe(false);
    });

    it('should use default limits for unknown actions', () => {
      const action = 'unknown:action';
      expect(isRateLimited(action)).toBe(false);
    });
  });

  describe('getRemainingRequests', () => {
    it('should return full limit for new action', () => {
      const action = 'run:create';
      const limit = RATE_LIMITS[action].maxRequests;
      expect(getRemainingRequests(action)).toBe(limit);
    });

    it('should decrement as requests are made', () => {
      const action = 'run:join';
      const limit = RATE_LIMITS[action].maxRequests;

      isRateLimited(action); // Make one request
      expect(getRemainingRequests(action)).toBe(limit - 1);

      isRateLimited(action); // Make another
      expect(getRemainingRequests(action)).toBe(limit - 2);
    });

    it('should return 0 when limit reached', () => {
      const action = 'auth:signup';
      const limit = RATE_LIMITS[action].maxRequests;

      for (let i = 0; i < limit; i++) {
        isRateLimited(action);
      }

      expect(getRemainingRequests(action)).toBe(0);
    });
  });

  describe('getResetTime', () => {
    it('should return 0 for new action', () => {
      expect(getResetTime('message:send')).toBe(0);
    });

    it('should return time remaining in window', () => {
      const action = 'comment:create';
      const windowMs = RATE_LIMITS[action].windowMs;

      isRateLimited(action); // Start the window

      // Should be close to full window
      const resetTime = getResetTime(action);
      expect(resetTime).toBeGreaterThan(0);
      expect(resetTime).toBeLessThanOrEqual(windowMs);
    });
  });

  describe('withRateLimit', () => {
    it('should allow function execution under limit', async () => {
      const mockFn = jest.fn().mockResolvedValue('success');
      const limitedFn = withRateLimit('api:read', mockFn);

      const result = await limitedFn();

      expect(mockFn).toHaveBeenCalled();
      expect(result).toBe('success');
    });

    it('should throw RateLimitError when limit exceeded', async () => {
      const action = 'auth:password_reset';
      const limit = RATE_LIMITS[action].maxRequests;
      const mockFn = jest.fn().mockResolvedValue('success');
      const limitedFn = withRateLimit(action, mockFn);

      // Exhaust the limit
      for (let i = 0; i < limit; i++) {
        await limitedFn();
      }

      // Next call should throw
      await expect(limitedFn()).rejects.toThrow(/Rate limit exceeded/);
    });

    it('should pass arguments to wrapped function', async () => {
      const mockFn = jest.fn().mockResolvedValue('result');
      const limitedFn = withRateLimit('api:write', mockFn);

      await limitedFn('arg1', 'arg2');

      expect(mockFn).toHaveBeenCalledWith('arg1', 'arg2');
    });
  });

  describe('checkRateLimit', () => {
    it('should not throw under limit', () => {
      expect(() => checkRateLimit('search:runs')).not.toThrow();
    });

    it('should throw RateLimitError when exceeded', () => {
      const action = 'upload:image';
      const limit = RATE_LIMITS[action].maxRequests;

      // Exhaust limit
      for (let i = 0; i < limit; i++) {
        isRateLimited(action);
      }

      expect(() => checkRateLimit(action)).toThrow(RateLimitError);
    });
  });

  describe('RateLimitError', () => {
    it('should have correct properties', () => {
      const error = new RateLimitError(5000);

      expect(error.name).toBe('RateLimitError');
      expect(error.code).toBe('RATE_LIMIT_EXCEEDED');
      expect(error.resetTime).toBe(5000);
      expect(error.message).toContain('5 seconds');
    });
  });
});

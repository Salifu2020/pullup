import { calculateDistance } from '../../src/utils/distance';

describe('Distance Utility', () => {
  describe('calculateDistance', () => {
    it('should return 0 for same coordinates', () => {
      const distance = calculateDistance(40.7128, -74.006, 40.7128, -74.006);
      expect(distance).toBe(0);
    });

    it('should calculate distance between NYC and LA correctly', () => {
      // NYC: 40.7128, -74.0060
      // LA: 34.0522, -118.2437
      // Expected: ~2445 mi (~3935 km)
      const distance = calculateDistance(40.7128, -74.006, 34.0522, -118.2437);
      expect(distance).toBeGreaterThan(2400);
      expect(distance).toBeLessThan(2500);
    });

    it('should calculate short distances correctly', () => {
      // Central Park to Times Square: ~2.5 km (~1.5 mi)
      const distance = calculateDistance(40.7829, -73.9654, 40.758, -73.9855);
      expect(distance).toBeGreaterThan(1);
      expect(distance).toBeLessThan(4);
    });

    it('should handle crossing the equator', () => {
      const distance = calculateDistance(1, 0, -1, 0);
      // 2 degrees of latitude is about 222 km (~138 mi)
      expect(distance).toBeGreaterThan(130);
      expect(distance).toBeLessThan(150);
    });

    it('should handle crossing the prime meridian', () => {
      const distance = calculateDistance(0, 1, 0, -1);
      // 2 degrees of longitude at equator is about 222 km (~138 mi)
      expect(distance).toBeGreaterThan(130);
      expect(distance).toBeLessThan(150);
    });

    it('should be symmetric', () => {
      const d1 = calculateDistance(40.7128, -74.006, 34.0522, -118.2437);
      const d2 = calculateDistance(34.0522, -118.2437, 40.7128, -74.006);
      expect(d1).toBeCloseTo(d2, 5);
    });
  });
});

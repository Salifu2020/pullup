/**
 * PullUp contact and social media info.
 * Used in Settings, Community Guidelines, and web footer.
 */

export const CONTACT = {
  email: 'pullup433@gmail.com',
  mailto: 'mailto:pullup433@gmail.com',

  social: {
    instagram: { label: 'Instagram', url: 'https://www.instagram.com/pullup305/', icon: 'logo-instagram' as const },
    twitter: { label: 'X (Twitter)', url: 'https://x.com/pullupapp', icon: 'logo-twitter' as const },
    linkedin: { label: 'LinkedIn', url: 'https://linkedin.com/company/pullup-inc', icon: 'logo-linkedin' as const },
  },
} as const;

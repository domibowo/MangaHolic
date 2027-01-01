/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.tsx', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // Ikut tema terang/gelap; nilainya di src/utils/palette.ts.
        ...Object.fromEntries(
          [
            'canvas',
            'canvas-elevated',
            'surface',
            'surface-soft',
            'hairline',
            'hairline-strong',
            'ink',
            'ink-secondary',
            'ink-muted',
            'ink-faint',
            'yellow-soft',
            'accent-teal',
            'teal-soft',
            'accent-coral',
            'coral-soft',
            'accent-rose',
            'rose-soft',
            'accent-sky',
            'sky-soft',
            'success',
            'success-soft',
            'warning',
            'warning-soft',
            'error',
            'error-soft',
          ].map((name) => [name, `var(--color-${name})`]),
        ),
        // Sama di kedua tema.
        'on-dark': '#f7f5f2',
        'brand-yellow': '#ffd02f',
        'brand-yellow-deep': '#fcb900',
        'ink-on-yellow': '#211f1c',
      },
      fontFamily: {
        // Nama family harus persis sama dengan nama font ter-embed (lihat
        // assets/fonts/) — font custom di RN tidak ikut fontWeight, jadi
        // setiap weight dibundle & dipetakan sebagai family terpisah.
        heading: ['Fraunces-SemiBold'],
        sans: ['Inter-Regular'],
        'sans-medium': ['Inter-Medium'],
        'sans-semibold': ['Inter-SemiBold'],
      },
      borderRadius: {
        xs: '4px',
        sm: '8px',
        md: '12px',
        lg: '16px',
        xl: '20px',
        xxl: '28px',
      },
      spacing: {
        xxs: '4px',
        xs: '8px',
        sm: '12px',
        md: '16px',
        lg: '20px',
        xl: '24px',
        xxl: '32px',
        xxxl: '40px',
        section: '48px',
      },
      fontSize: {
        'heading-1': ['24px', { lineHeight: '30px' }],
        'heading-2': ['20px', { lineHeight: '26px' }],
        'heading-3': ['17px', { lineHeight: '22px' }],
        title: ['16px', { lineHeight: '22px' }],
        'body-md': ['15px', { lineHeight: '22px' }],
        'body-sm': ['13px', { lineHeight: '18px' }],
        caption: ['12px', { lineHeight: '16px' }],
        eyebrow: ['11px', { lineHeight: '14px', letterSpacing: '0.4px' }],
        button: ['15px', { lineHeight: '20px' }],
      },
    },
  },
  plugins: [],
};

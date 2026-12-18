import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

export default {
	darkMode: ["class"],
	content: ["./index.html", "./src/**/*.{ts,tsx}"],
	prefix: "",
	theme: {
		container: {
			center: true,
			padding: { DEFAULT: '1rem', sm: '1.5rem', lg: '2rem' },
			screens: {
				'2xl': '1280px'
			}
		},
		extend: {
			fontFamily: {
				sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
				display: ['"Bricolage Grotesque"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
			},
			colors: {
				border: 'hsl(var(--border))',
				input: 'hsl(var(--input))',
				ring: 'hsl(var(--ring))',
				background: 'hsl(var(--background))',
				foreground: 'hsl(var(--foreground))',
				primary: {
					DEFAULT: 'hsl(var(--primary))',
					foreground: 'hsl(var(--primary-foreground))'
				},
				secondary: {
					DEFAULT: 'hsl(var(--secondary))',
					foreground: 'hsl(var(--secondary-foreground))'
				},
				destructive: {
					DEFAULT: 'hsl(var(--destructive))',
					foreground: 'hsl(var(--destructive-foreground))'
				},
				success: {
					DEFAULT: 'hsl(var(--success))',
					foreground: 'hsl(var(--success-foreground))'
				},
				warning: 'hsl(var(--warning))',
				muted: {
					DEFAULT: 'hsl(var(--muted))',
					foreground: 'hsl(var(--muted-foreground))'
				},
				accent: {
					DEFAULT: 'hsl(var(--accent))',
					foreground: 'hsl(var(--accent-foreground))'
				},
				popover: {
					DEFAULT: 'hsl(var(--popover))',
					foreground: 'hsl(var(--popover-foreground))'
				},
				card: {
					DEFAULT: 'hsl(var(--card))',
					foreground: 'hsl(var(--card-foreground))'
				},
				opt: {
					a: 'hsl(var(--opt-a))',
					'a-fg': 'hsl(var(--opt-a-fg))',
					b: 'hsl(var(--opt-b))',
					'b-fg': 'hsl(var(--opt-b-fg))',
					c: 'hsl(var(--opt-c))',
					'c-fg': 'hsl(var(--opt-c-fg))',
					d: 'hsl(var(--opt-d))',
					'd-fg': 'hsl(var(--opt-d-fg))',
				},
				gold: 'hsl(var(--gold))',
				silver: 'hsl(var(--silver))',
				bronze: 'hsl(var(--bronze))',
				sidebar: {
					DEFAULT: 'hsl(var(--sidebar-background))',
					foreground: 'hsl(var(--sidebar-foreground))',
					primary: 'hsl(var(--sidebar-primary))',
					'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
					accent: 'hsl(var(--sidebar-accent))',
					'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
					border: 'hsl(var(--sidebar-border))',
					ring: 'hsl(var(--sidebar-ring))'
				}
			},
			borderRadius: {
				lg: 'var(--radius)',
				md: 'calc(var(--radius) - 4px)',
				sm: 'calc(var(--radius) - 6px)'
			},
			keyframes: {
				'accordion-down': {
					from: { height: '0' },
					to: { height: 'var(--radix-accordion-content-height)' }
				},
				'accordion-up': {
					from: { height: 'var(--radix-accordion-content-height)' },
					to: { height: '0' }
				},
				'rise': {
					from: { opacity: '0', transform: 'translateY(12px)' },
					to: { opacity: '1', transform: 'translateY(0)' }
				},
				'pop': {
					'0%': { opacity: '0', transform: 'scale(0.85)' },
					'60%': { opacity: '1', transform: 'scale(1.04)' },
					'100%': { opacity: '1', transform: 'scale(1)' }
				},
				'grow-x': {
					from: { transform: 'scaleX(0)' },
					to: { transform: 'scaleX(1)' }
				},
				'grow-y': {
					from: { transform: 'scaleY(0)' },
					to: { transform: 'scaleY(1)' }
				},
				'float': {
					'0%, 100%': { transform: 'translateY(0)' },
					'50%': { transform: 'translateY(-8px)' }
				},
				'shake': {
					'0%, 100%': { transform: 'translateX(0)' },
					'20%, 60%': { transform: 'translateX(-6px)' },
					'40%, 80%': { transform: 'translateX(6px)' }
				},
				'shimmer': {
					from: { backgroundPosition: '200% 0' },
					to: { backgroundPosition: '-200% 0' }
				}
			},
			animation: {
				'accordion-down': 'accordion-down 0.2s ease-out',
				'accordion-up': 'accordion-up 0.2s ease-out',
				'rise': 'rise 0.45s cubic-bezier(0.2, 0.8, 0.2, 1) both',
				'pop': 'pop 0.45s cubic-bezier(0.2, 0.8, 0.2, 1) both',
				'grow-x': 'grow-x 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both',
				'grow-y': 'grow-y 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both',
				'float': 'float 5s ease-in-out infinite',
				'shake': 'shake 0.45s ease-in-out',
				'shimmer': 'shimmer 2.4s linear infinite'
			}
		}
	},
	plugins: [animate],
} satisfies Config;

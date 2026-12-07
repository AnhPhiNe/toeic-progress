/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_API_URL?: string;
  readonly VITE_TURNSTILE_SITE_KEY?: string;
  readonly VITE_ENABLE_EMAIL_OTP?: string;
  readonly VITE_OPERATOR_NAME?: string;
  readonly VITE_SUPPORT_EMAIL?: string;
  /** 'off' hides the first-visit page tips (set by the e2e web server). */
  readonly VITE_GUIDE_TIPS?: string;
  readonly VITE_FIRST_VISIT?: string;
  /** 'off' hides the install / reminder sheets and the weekly card (set by the e2e web server). */
  readonly VITE_RETURN_NUDGES?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

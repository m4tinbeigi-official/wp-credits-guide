window.WP_CREDITS_CONFIG = {
  // GitHub repository hosting this GitHub Pages site
  REPO_OWNER: "m4tinbeigi-official",
  REPO_NAME: "wp-credits-guide",
  DEFAULT_BRANCH: "main",

  // GitHub usernames (lowercase) granted Admin Panel access
  ADMIN_LOGINS: ["m4tinbeigi-official"],

  // Default language on first visit ("en" = English)
  DEFAULT_LANG: "en",

  // Optional: If you deploy a lightweight GitHub OAuth proxy (e.g., Cloudflare Worker),
  // put its base URL here (without trailing slash) to enable 1-click "Continue with GitHub" OAuth.
  // Example: "https://wp-credits-oauth.your-name.workers.dev"
  OAUTH_PROXY_URL: "",

  // Data file paths inside the repository
  STUDENTS_PATH: "data/students.json",
  CONTENT_PATH: "data/content.json",

  // Sequential learning stages (each requires Admin approval to unlock the next)
  STAGES: [
    { id: 1, key: "onboarding", icon: "1" },
    { id: 2, key: "community", icon: "2" },
    { id: 3, key: "project", icon: "3" },
    { id: 4, key: "wrapup", icon: "4" }
  ],

  // Supported languages (default English + 10 major world languages)
  LANGUAGES: [
    { code: "en", nativeName: "English", dir: "ltr", flag: "🇬🇧" },
    { code: "es", nativeName: "Español", dir: "ltr", flag: "🇪🇸" },
    { code: "fa", nativeName: "فارسی", dir: "rtl", flag: "🇮🇷" },
    { code: "zh", nativeName: "中文", dir: "ltr", flag: "🇨🇳" },
    { code: "hi", nativeName: "हिन्दी", dir: "ltr", flag: "🇮🇳" },
    { code: "ar", nativeName: "العربية", dir: "rtl", flag: "🇸🇦" },
    { code: "fr", nativeName: "Français", dir: "ltr", flag: "🇫🇷" },
    { code: "pt", nativeName: "Português", dir: "ltr", flag: "🇧🇷" },
    { code: "ru", nativeName: "Русский", dir: "ltr", flag: "🇷🇺" },
    { code: "de", nativeName: "Deutsch", dir: "ltr", flag: "🇩🇪" },
    { code: "ja", nativeName: "日本語", dir: "ltr", flag: "🇯🇵" }
  ]
};

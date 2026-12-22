ALTER TABLE "user_theme_prefs" ADD COLUMN "saved_themes" text[] DEFAULT ARRAY[]::text[] NOT NULL;

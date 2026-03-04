# Supabase Migrations

This folder contains SQL migrations for Sieve's database schema.

## Apply migration (quickest)

1. Open your Supabase project dashboard.
2. Go to SQL Editor.
3. Open and run, in order:
	- `supabase/migrations/202603020001_init_sieve.sql`
	- `supabase/migrations/202603020002_capture_targets.sql`

## Apply migration (CLI)

If you use Supabase CLI:

```bash
supabase db push
```

Run the command from `web/` after linking your project.
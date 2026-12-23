ALTER TABLE "assets" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "exports" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "assets" CASCADE;--> statement-breakpoint
DROP TABLE "exports" CASCADE;--> statement-breakpoint
ALTER TABLE "cvs" ALTER COLUMN "template_id" SET DEFAULT 'clasico-ats';--> statement-breakpoint
ALTER TABLE "cvs" DROP COLUMN "font_family";--> statement-breakpoint
ALTER TABLE "cvs" DROP COLUMN "is_public";--> statement-breakpoint
ALTER TABLE "cvs" DROP COLUMN "public_pdf_url";--> statement-breakpoint
ALTER TABLE "cvs" DROP COLUMN "public_docx_url";--> statement-breakpoint
ALTER TABLE "cvs" DROP COLUMN "shared_at";--> statement-breakpoint
DROP TYPE "public"."export_format";--> statement-breakpoint
DROP TYPE "public"."export_status";
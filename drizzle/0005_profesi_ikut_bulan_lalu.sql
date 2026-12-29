ALTER TABLE "slip_gaji" ADD COLUMN "tunjangan_profesi_diisi" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Profesi yang sudah terisi dianggap isian HRD: tidak ditimpa periode sebelumnya
UPDATE "slip_gaji" SET "tunjangan_profesi_diisi" = true WHERE "tunjangan_profesi" > 0;

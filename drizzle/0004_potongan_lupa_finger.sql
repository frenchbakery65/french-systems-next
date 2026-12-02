ALTER TABLE "pengaturan_gaji" ADD COLUMN "potongan_lupa_finger" bigint DEFAULT 5000 NOT NULL;--> statement-breakpoint
ALTER TABLE "slip_gaji" ADD COLUMN "lupa_finger" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "slip_gaji" ADD COLUMN "pot_finger" bigint DEFAULT 0 NOT NULL;
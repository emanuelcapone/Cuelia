CREATE TABLE "share_group" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "share_group_member" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"verified_by_user_id" text NOT NULL,
	"joined_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"default_theme" text DEFAULT 'dark' NOT NULL,
	"allow_remote_control" boolean DEFAULT true NOT NULL,
	"stage_view_enabled" boolean DEFAULT true NOT NULL,
	"session_note" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "workspace_id" text;--> statement-breakpoint
ALTER TABLE "share_group_member" ADD CONSTRAINT "share_group_member_group_id_share_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."share_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share_group_member" ADD CONSTRAINT "share_group_member_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share_group_member" ADD CONSTRAINT "share_group_member_verified_by_user_id_user_id_fk" FOREIGN KEY ("verified_by_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "share_group_member_group_workspace_uidx" ON "share_group_member" USING btree ("group_id","workspace_id");--> statement-breakpoint
CREATE INDEX "share_group_member_workspace_id_idx" ON "share_group_member" USING btree ("workspace_id");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_workspace_id_idx" ON "user" USING btree ("workspace_id");
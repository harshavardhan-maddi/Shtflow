CREATE TABLE "announcements" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"audience" text DEFAULT 'All' NOT NULL,
	"target_team_id" integer,
	"priority" text DEFAULT 'Normal' NOT NULL,
	"created_by_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attendance" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"work_date" text NOT NULL,
	"status" text DEFAULT 'Present' NOT NULL,
	"first_punch_in_at" timestamp,
	"last_punch_out_at" timestamp,
	"total_worked_minutes" integer DEFAULT 0 NOT NULL,
	"break_minutes" integer DEFAULT 0 NOT NULL,
	"notes" text DEFAULT '',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attendance_corrections" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"work_date" text NOT NULL,
	"requested_punch_in" text NOT NULL,
	"requested_punch_out" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"reviewed_by_id" integer,
	"review_comment" text DEFAULT '',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"reviewed_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "attendance_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"attendance_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"punch_in_at" timestamp NOT NULL,
	"punch_out_at" timestamp,
	"duration_minutes" integer DEFAULT 0 NOT NULL,
	"break_minutes" integer DEFAULT 0 NOT NULL,
	"source" text DEFAULT 'Mobile' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor_employee_id" integer,
	"actor_name" text NOT NULL,
	"actor_role" text NOT NULL,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text DEFAULT '',
	"details_json" text DEFAULT '{}',
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consent_records" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"policy_version" text NOT NULL,
	"consent_category" text NOT NULL,
	"accepted" boolean NOT NULL,
	"recorded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "daily_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_date" text NOT NULL,
	"employee_id" integer NOT NULL,
	"task_id" integer,
	"work_completed" text NOT NULL,
	"progress_percent" integer DEFAULT 0 NOT NULL,
	"work_remaining" text DEFAULT '',
	"challenges" text DEFAULT '',
	"next_day_plan" text DEFAULT '',
	"attachments_json" text DEFAULT '[]',
	"review_status" text DEFAULT 'Pending' NOT NULL,
	"reviewed_by_id" integer,
	"review_comment" text DEFAULT '',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employees" (
	"id" serial PRIMARY KEY NOT NULL,
	"firebase_uid" text,
	"employee_id" text NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"mobile_hash" text NOT NULL,
	"mobile_salt" text NOT NULL,
	"mobile_masked" text NOT NULL,
	"avatar_url" text DEFAULT '',
	"designation" text NOT NULL,
	"department" text NOT NULL,
	"role_id" integer,
	"role_slug" text DEFAULT 'staff' NOT NULL,
	"team_id" integer,
	"team_leader_id" integer,
	"date_of_joining" text NOT NULL,
	"employment_type" text DEFAULT 'Full-Time' NOT NULL,
	"daily_working_hours" integer DEFAULT 8 NOT NULL,
	"weekly_working_days" integer DEFAULT 5 NOT NULL,
	"shift_start_time" text DEFAULT '09:30' NOT NULL,
	"shift_end_time" text DEFAULT '18:30' NOT NULL,
	"break_duration_minutes" integer DEFAULT 60 NOT NULL,
	"status" text DEFAULT 'Active' NOT NULL,
	"mobile_access_enabled" boolean DEFAULT true NOT NULL,
	"consent_accepted" boolean DEFAULT false NOT NULL,
	"consent_version" text DEFAULT '',
	"consent_accepted_at" timestamp,
	"shutdown_at" timestamp,
	"shutdown_date" text DEFAULT '',
	"shutdown_reason" text DEFAULT '',
	"previous_role_slug" text DEFAULT '',
	"previous_designation" text DEFAULT '',
	"retrieved_at" timestamp,
	"retrieved_date" text DEFAULT '',
	"retrieved_reason" text DEFAULT '',
	"retrieval_mode" text DEFAULT '',
	"lifecycle_history_json" text DEFAULT '[]',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "employees_firebase_uid_unique" UNIQUE("firebase_uid"),
	CONSTRAINT "employees_employee_id_unique" UNIQUE("employee_id"),
	CONSTRAINT "employees_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "holidays" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"holiday_date" text NOT NULL,
	"description" text DEFAULT '',
	"category" text DEFAULT 'Organisation Holidays' NOT NULL,
	"scope" text DEFAULT 'Organisation' NOT NULL,
	"target_team_id" integer,
	"created_by_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leave_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"leave_type" text NOT NULL,
	"start_date" text NOT NULL,
	"end_date" text NOT NULL,
	"duration_type" text DEFAULT 'Full Day' NOT NULL,
	"reason" text NOT NULL,
	"supporting_doc_name" text DEFAULT '',
	"contact_during_leave" text DEFAULT '',
	"status" text DEFAULT 'Pending' NOT NULL,
	"team_leader_decision" text DEFAULT 'Pending',
	"team_leader_comment" text DEFAULT '',
	"team_leader_reviewed_by_id" integer,
	"final_decision_by_id" integer,
	"final_comment" text DEFAULT '',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"recipient_employee_id" integer NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"category" text DEFAULT 'announcement' NOT NULL,
	"related_entity_type" text DEFAULT '',
	"related_entity_id" integer,
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organisation_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"org_name" text DEFAULT 'Sakith Harvan Technologies' NOT NULL,
	"product_name" text DEFAULT 'SHT Workspace' NOT NULL,
	"tagline" text DEFAULT 'One Workspace. Every Task. One Team.' NOT NULL,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"default_shift_start" text DEFAULT '09:30' NOT NULL,
	"default_shift_end" text DEFAULT '18:30' NOT NULL,
	"grace_period_minutes" integer DEFAULT 15 NOT NULL,
	"absence_deadline_time" text DEFAULT '13:00' NOT NULL,
	"half_day_threshold_hours" integer DEFAULT 4 NOT NULL,
	"default_break_minutes" integer DEFAULT 60 NOT NULL,
	"weekly_off_days_json" text DEFAULT '["Saturday","Sunday"]' NOT NULL,
	"leave_approval_hierarchy" text DEFAULT 'team_leader_then_admin' NOT NULL,
	"policy_version" text DEFAULT '2026.1' NOT NULL,
	"retention_days" integer DEFAULT 1825 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "otp_challenges" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"code_hash" text NOT NULL,
	"code_salt" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"used_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "permission_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"permission_type" text NOT NULL,
	"request_date" text NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"reviewed_by_id" integer,
	"review_comment" text DEFAULT '',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text NOT NULL,
	"permissions_json" text NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "roles_name_unique" UNIQUE("name"),
	CONSTRAINT "roles_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "subtasks" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_id" integer NOT NULL,
	"title" text NOT NULL,
	"assigned_employee_id" integer,
	"is_completed" boolean DEFAULT false NOT NULL,
	"due_date" text DEFAULT '',
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_updates" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"update_type" text DEFAULT 'progress' NOT NULL,
	"progress_percent" integer DEFAULT 0 NOT NULL,
	"work_completed" text DEFAULT '',
	"work_remaining" text DEFAULT '',
	"challenges_faced" text DEFAULT '',
	"comment" text DEFAULT '',
	"attachments_json" text DEFAULT '[]',
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_code" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"category" text DEFAULT 'Engineering' NOT NULL,
	"priority" text DEFAULT 'Medium' NOT NULL,
	"status" text DEFAULT 'Assigned' NOT NULL,
	"assigned_employee_id" integer,
	"assigned_team_id" integer,
	"assigned_team_leader_id" integer,
	"created_by_id" integer,
	"start_date" text NOT NULL,
	"due_date" text NOT NULL,
	"estimated_hours" integer DEFAULT 8 NOT NULL,
	"progress_percent" integer DEFAULT 0 NOT NULL,
	"requires_review" boolean DEFAULT true NOT NULL,
	"instructions" text DEFAULT '',
	"expected_deliverables" text DEFAULT '',
	"reference_links_json" text DEFAULT '[]',
	"attachments_json" text DEFAULT '[]',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tasks_task_code_unique" UNIQUE("task_code")
);
--> statement-breakpoint
CREATE TABLE "team_members" (
	"id" serial PRIMARY KEY NOT NULL,
	"team_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"role_in_team" text DEFAULT 'Member' NOT NULL,
	"joined_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"department" text NOT NULL,
	"team_leader_employee_code" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "teams_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "user_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"employee_id" integer NOT NULL,
	"channel" text DEFAULT 'mobile' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_target_team_id_teams_id_fk" FOREIGN KEY ("target_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_created_by_id_employees_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_reviewed_by_id_employees_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_attendance_id_attendance_id_fk" FOREIGN KEY ("attendance_id") REFERENCES "public"."attendance"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_employee_id_employees_id_fk" FOREIGN KEY ("actor_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_reports" ADD CONSTRAINT "daily_reports_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_reports" ADD CONSTRAINT "daily_reports_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_reports" ADD CONSTRAINT "daily_reports_reviewed_by_id_employees_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_target_team_id_teams_id_fk" FOREIGN KEY ("target_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_created_by_id_employees_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_team_leader_reviewed_by_id_employees_id_fk" FOREIGN KEY ("team_leader_reviewed_by_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_final_decision_by_id_employees_id_fk" FOREIGN KEY ("final_decision_by_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_employee_id_employees_id_fk" FOREIGN KEY ("recipient_employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "otp_challenges" ADD CONSTRAINT "otp_challenges_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_requests" ADD CONSTRAINT "permission_requests_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_requests" ADD CONSTRAINT "permission_requests_reviewed_by_id_employees_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subtasks" ADD CONSTRAINT "subtasks_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subtasks" ADD CONSTRAINT "subtasks_assigned_employee_id_employees_id_fk" FOREIGN KEY ("assigned_employee_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_updates" ADD CONSTRAINT "task_updates_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_updates" ADD CONSTRAINT "task_updates_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assigned_employee_id_employees_id_fk" FOREIGN KEY ("assigned_employee_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assigned_team_id_teams_id_fk" FOREIGN KEY ("assigned_team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assigned_team_leader_id_employees_id_fk" FOREIGN KEY ("assigned_team_leader_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_by_id_employees_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_attendance_emp_date" ON "attendance" USING btree ("employee_id","work_date");--> statement-breakpoint
CREATE INDEX "idx_attendance_date" ON "attendance" USING btree ("work_date");--> statement-breakpoint
CREATE INDEX "idx_att_sessions_emp_active" ON "attendance_sessions" USING btree ("employee_id","is_active");--> statement-breakpoint
CREATE INDEX "idx_audit_created" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_consent_emp" ON "consent_records" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "idx_daily_reports_date" ON "daily_reports" USING btree ("report_date");--> statement-breakpoint
CREATE INDEX "idx_daily_reports_emp" ON "daily_reports" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "idx_employees_team" ON "employees" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "idx_employees_role" ON "employees" USING btree ("role_slug");--> statement-breakpoint
CREATE INDEX "idx_employees_department" ON "employees" USING btree ("department");--> statement-breakpoint
CREATE INDEX "idx_holidays_date" ON "holidays" USING btree ("holiday_date");--> statement-breakpoint
CREATE INDEX "idx_leave_emp" ON "leave_requests" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "idx_leave_status" ON "leave_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_notif_recipient" ON "notifications" USING btree ("recipient_employee_id","is_read");--> statement-breakpoint
CREATE INDEX "idx_perm_emp" ON "permission_requests" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "idx_task_updates_task" ON "task_updates" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "idx_tasks_assignee" ON "tasks" USING btree ("assigned_employee_id");--> statement-breakpoint
CREATE INDEX "idx_tasks_team" ON "tasks" USING btree ("assigned_team_id");--> statement-breakpoint
CREATE INDEX "idx_tasks_status" ON "tasks" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_team_members_team_emp" ON "team_members" USING btree ("team_id","employee_id");
CREATE TABLE "price_hour" (
	"league" text NOT NULL,
	"hour_start" timestamp with time zone NOT NULL,
	"divine_volume" bigint NOT NULL,
	"exalted_volume" bigint NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "price_hour_league_hour_start_pk" PRIMARY KEY("league","hour_start"),
	CONSTRAINT "price_hour_divine_volume_check" CHECK ("price_hour"."divine_volume" >= 0),
	CONSTRAINT "price_hour_exalted_volume_check" CHECK ("price_hour"."exalted_volume" >= 0)
);

CREATE TABLE IF NOT EXISTS users(
 id uuid PRIMARY KEY, token_hash char(64) UNIQUE NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS assessments(
 user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
 answers jsonb NOT NULL DEFAULT '{}', report jsonb,
 revision int NOT NULL DEFAULT 0 CHECK(revision>=0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(jsonb_typeof(answers)='object')
);
CREATE TABLE IF NOT EXISTS subscriptions(
 user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
 subscription_status text NOT NULL DEFAULT 'free' CHECK(subscription_status IN ('free','active')),
 paid_at timestamptz,
 CHECK ((subscription_status='active')=(paid_at IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS preferences(
 user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
 settings jsonb NOT NULL,
 start_date date NOT NULL
);
CREATE TABLE IF NOT EXISTS journal(
 user_id uuid REFERENCES users ON DELETE CASCADE,
 day date NOT NULL,
 flags jsonb NOT NULL DEFAULT '{}',
 weight numeric(4,1) CHECK(weight BETWEEN 30 AND 200),
 PRIMARY KEY(user_id,day)
);

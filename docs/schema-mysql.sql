-- Generated from backend/app/models.py
-- MySQL requires 8.0.16+ for enforced CHECK constraints.

CREATE TABLE users (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	email VARCHAR(254) NOT NULL, 
	password_hash VARCHAR(256) NOT NULL, 
	`role` VARCHAR(16) NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	gender VARCHAR(20), 
	education VARCHAR(100), 
	title VARCHAR(100), 
	phone VARCHAR(40), 
	organization VARCHAR(200), 
	department VARCHAR(200), 
	address VARCHAR(300), 
	postal_code VARCHAR(20), 
	homepage VARCHAR(500), 
	biography TEXT, 
	photo_file_id INTEGER, 
	is_reviewer BOOL NOT NULL, 
	capacity INTEGER NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_user_role CHECK (role IN ('author','expert','admin')), 
	CONSTRAINT ck_expert_capacity CHECK (capacity BETWEEN 1 AND 100)
);

CREATE UNIQUE INDEX ix_users_email ON users (email);

CREATE TABLE papers (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	number VARCHAR(40) NOT NULL, 
	owner_id INTEGER NOT NULL, 
	type VARCHAR(50) NOT NULL, 
	title_zh VARCHAR(500) NOT NULL, 
	title_en VARCHAR(500) NOT NULL, 
	abstract_zh TEXT NOT NULL, 
	abstract_en TEXT NOT NULL, 
	status VARCHAR(24) NOT NULL, 
	version INTEGER NOT NULL, 
	created_at DATETIME NOT NULL, 
	updated_at DATETIME NOT NULL, 
	submitted_at DATETIME, 
	decision_note TEXT, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_paper_status CHECK (status IN ('draft','submitted','reviewing','reviewed','accepted','rejected','final_submitted')), 
	UNIQUE (number)
);

CREATE INDEX ix_papers_status ON papers (status);

CREATE INDEX ix_papers_owner_id ON papers (owner_id);

CREATE TABLE affiliations (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	organization VARCHAR(200) NOT NULL, 
	department VARCHAR(200) NOT NULL, 
	postal_code VARCHAR(20) NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (organization, department, postal_code)
);

CREATE TABLE files (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	owner_id INTEGER NOT NULL, 
	paper_id INTEGER, 
	kind VARCHAR(20) NOT NULL, 
	name VARCHAR(255) NOT NULL, 
	storage_name VARCHAR(80) NOT NULL, 
	mime VARCHAR(100) NOT NULL, 
	size INTEGER NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_file_size CHECK (size > 0 AND size <= 10485760), 
	UNIQUE (storage_name)
);

CREATE INDEX ix_files_paper_id ON files (paper_id);

CREATE TABLE conference_settings (
	id INTEGER NOT NULL, 
	data JSON NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE topics (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	name VARCHAR(200) NOT NULL, 
	introduction TEXT, 
	max_talks INTEGER NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE registrations (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	name VARCHAR(100) NOT NULL, 
	email VARCHAR(254) NOT NULL, 
	organization VARCHAR(250) NOT NULL, 
	phone VARCHAR(40) NOT NULL, 
	accommodation BOOL NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (email)
);

CREATE TABLE outbox (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	recipient VARCHAR(254) NOT NULL, 
	subject VARCHAR(300) NOT NULL, 
	body TEXT NOT NULL, 
	`sensitive` BOOL NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	error TEXT, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE sessions (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	token_hash VARCHAR(64) NOT NULL, 
	user_id INTEGER NOT NULL, 
	expires_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (token_hash), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE expert_keywords (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	user_id INTEGER NOT NULL, 
	zh VARCHAR(100) NOT NULL, 
	en VARCHAR(100) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_expert_keywords_user_id ON expert_keywords (user_id);

CREATE TABLE paper_keywords (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	paper_id INTEGER NOT NULL, 
	zh VARCHAR(100) NOT NULL, 
	en VARCHAR(100) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(paper_id) REFERENCES papers (id) ON DELETE CASCADE
);

CREATE TABLE paper_authors (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	paper_id INTEGER NOT NULL, 
	position INTEGER NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	pinyin VARCHAR(150), 
	email VARCHAR(254), 
	postal_code VARCHAR(20), 
	is_first BOOL NOT NULL, 
	corresponding_order INTEGER, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_author_position CHECK (position > 0), 
	CONSTRAINT ck_corresponding_order CHECK (corresponding_order IS NULL OR corresponding_order > 0), 
	FOREIGN KEY(paper_id) REFERENCES papers (id) ON DELETE CASCADE
);

CREATE TABLE assignments (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	paper_id INTEGER NOT NULL, 
	expert_id INTEGER NOT NULL, 
	published BOOL NOT NULL, 
	score INTEGER NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (paper_id, expert_id), 
	FOREIGN KEY(paper_id) REFERENCES papers (id) ON DELETE CASCADE, 
	FOREIGN KEY(expert_id) REFERENCES users (id)
);

CREATE INDEX ix_assignments_expert_id ON assignments (expert_id);

CREATE INDEX ix_assignments_paper_id ON assignments (paper_id);

CREATE TABLE content_items (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	kind VARCHAR(30) NOT NULL, 
	title VARCHAR(300) NOT NULL, 
	body TEXT, 
	metadata JSON, 
	file_id INTEGER, 
	sort_order INTEGER NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(file_id) REFERENCES files (id) ON DELETE SET NULL
);

CREATE INDEX ix_content_items_kind ON content_items (kind);

CREATE TABLE talks (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	topic_id INTEGER NOT NULL, 
	expert_id INTEGER NOT NULL, 
	title VARCHAR(300) NOT NULL, 
	abstract TEXT, 
	scheduled_at VARCHAR(100), 
	location VARCHAR(200), 
	file_id INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(topic_id) REFERENCES topics (id) ON DELETE CASCADE, 
	FOREIGN KEY(expert_id) REFERENCES users (id), 
	FOREIGN KEY(file_id) REFERENCES files (id) ON DELETE SET NULL
);

CREATE TABLE author_affiliations (
	author_id INTEGER NOT NULL, 
	affiliation_id INTEGER NOT NULL, 
	PRIMARY KEY (author_id, affiliation_id), 
	FOREIGN KEY(author_id) REFERENCES paper_authors (id) ON DELETE CASCADE, 
	FOREIGN KEY(affiliation_id) REFERENCES affiliations (id)
);

CREATE TABLE reviews (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	assignment_id INTEGER NOT NULL, 
	conformity VARCHAR(40), 
	coverage VARCHAR(40), 
	innovation VARCHAR(40), 
	integrality VARCHAR(40), 
	presentation VARCHAR(40), 
	depth VARCHAR(40), 
	english VARCHAR(40), 
	organization VARCHAR(40), 
	recommendation VARCHAR(40), 
	reject_reasons JSON, 
	comments TEXT, 
	submitted BOOL NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (assignment_id), 
	FOREIGN KEY(assignment_id) REFERENCES assignments (id) ON DELETE CASCADE
);

ALTER TABLE papers ADD FOREIGN KEY(owner_id) REFERENCES users (id);

ALTER TABLE files ADD FOREIGN KEY(paper_id) REFERENCES papers (id) ON DELETE CASCADE;

ALTER TABLE files ADD FOREIGN KEY(owner_id) REFERENCES users (id);

ALTER TABLE users ADD FOREIGN KEY(photo_file_id) REFERENCES files (id) ON DELETE SET NULL;

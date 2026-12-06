CREATE TABLE community_profiles (
  user_id text PRIMARY KEY,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  mode text NOT NULL CHECK (mode IN ('personal','professional')),
  category text CHECK (category IN ('mechanics','bodywork','detailing','parts','creator','other')),
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio)<=240),
  city text NOT NULL DEFAULT '' CHECK (char_length(city)<=80),
  contact_url text CHECK (char_length(contact_url)<=1000),
  CHECK (mode='professional' OR (category IS NULL AND contact_url IS NULL))
);

ALTER TABLE community_pages
  ADD COLUMN category text CHECK (category IN ('workshop','store','club','brand','other')),
  ADD COLUMN bio text NOT NULL DEFAULT '' CHECK (char_length(bio)<=240),
  ADD COLUMN city text NOT NULL DEFAULT '' CHECK (char_length(city)<=80),
  ADD COLUMN contact_url text CHECK (char_length(contact_url)<=1000);

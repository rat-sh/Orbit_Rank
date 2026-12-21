-- Orbit canonical foundation. Extensible discriminator fields remain checked
-- text columns in their owning domain tables; unused PostgreSQL enums are not
-- created, avoiding a second type contract that the application never uses.
-- Policies, grants, and supporting indexes are centralized in later migrations.

create extension if not exists "pgcrypto";

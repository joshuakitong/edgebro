-- Feature 19: trades created by an import are labelled "Imported" for good, instead of a
-- "Draft" flag that saving cleared. Same column, clearer name; existing values carry over.
alter table public.trades rename column is_draft to is_imported;

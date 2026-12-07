-- Keep the standalone Giphy image syntax and storage cap in sync with
-- packages/mustard-notes/src/shared/content-length.ts.
CREATE FUNCTION public.mustard_content_within_limit(content text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = ''
AS $function$
  SELECT char_length(content) <= 8192 AND char_length(btrim(regexp_replace(
    content,
    $regex$^!\[\]\(https://media[0-9]*\.giphy\.com/media/[^()\s?]+\.gif(?:\?[^()\s]*)?(?: "mustard:image-width=[0-9]+")?\)(?=\r?$)(?:\r?\n){0,2}$regex$,
    '',
    'gn'
  ), E' \t\r\n')) <= 300;
$function$;

ALTER TABLE public.notes
  DROP CONSTRAINT content_max_length,
  ADD CONSTRAINT content_max_length CHECK (public.mustard_content_within_limit(content));

ALTER TABLE public.comments
  DROP CONSTRAINT comment_content_max_length,
  ADD CONSTRAINT comment_content_max_length CHECK (public.mustard_content_within_limit(content));

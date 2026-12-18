# Essays on Substack, and emails to subscribers

Substack is the one email list. The site's sign-up box already adds people to it, and a Substack post published
with email on is what reaches subscribers' inboxes.

## What Substack can and cannot do (checked December 12, 2026)

- **No publishing API.** Substack's developer API only reads public profile data. Nothing outside Substack can
  create a post or send its email. Tools that claim to do it log in as you with unofficial calls; they are not used here.
- **Importer.** Substack, Settings, Import reads a feed once, when you run it, and adds the posts to your archive.
  It does not keep watching the feed. Imported posts are not emailed.
- **New posts written or pasted in Substack's editor** can be published with "Send via email".

## Back catalogue: one import

1. In Substack, open Settings, then Import.
2. Give it `https://immigranteconomist.com/substack/import-feed.xml` (full text of every essay).
3. Check a few imported posts, then publish.

The feed has no dates while `PUBLISH_DATES` is False in `scripts/build-seo.py`, so Substack dates the posts itself.
Each post can be re-dated in Substack's post settings.

## Each new essay: paste and send (about 2 minutes)

1. Add the essay to the site as usual, then run the build (below) and push.
2. Open `https://immigranteconomist.com/substack/<slug>.html` (the list is at `/substack/`).
3. Copy the title, subtitle and body into a new Substack post, check the pictures, and publish with email on.
4. Put the new post's address in the essay's entry in `content-manifest.json` as `substackUrl`, then run the
   build again. The essay then shows a "Discuss on Substack" link.

Each Substack copy ends with a line saying the essay first appeared on the site, with a link back.
The copy pages carry `noindex`, so search engines leave them out.

## Keeping the import from adding a second copy

The import file leaves out every essay that is already on Substack (`substackUrl` in its manifest entry), every essay
scheduled there (`"substackScheduled": true`) and every essay kept for a weekly email (`"substackEmail": true`). Mark
the essays you plan to post or email before you run the import. Once a scheduled post is live, swap its
`substackScheduled` for its `substackUrl`, so the essay page gets its Discuss on Substack link.

## Build order

```
python3 scripts/build-seo.py
python3 scripts/build-substack.py
python3 scripts/stamp-assets.py
```

`python3 scripts/build-substack.py --check` lists anything out of date without changing it.

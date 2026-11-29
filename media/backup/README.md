# Media backup

Retired media kept on purpose (older showreels). The publish workflow never removes files from this folder.

Each file is sealed like the rest of `media/`, with a random-ID name. Its readable name is in the sealed `media/index.pack`.
To get them back with their names, set up the key as in Option B of [RESTORE.md](../../RESTORE.md), then:

```
node tools/site-lock.mjs media-export ~/Desktop/portfolio-media
```

The retired files are then in `~/Desktop/portfolio-media/backup/`.

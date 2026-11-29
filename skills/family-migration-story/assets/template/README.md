# Family story video (Remotion)

Made by the `family-migration-story` skill. Everything family-specific is in `src/data/`:
story.json (scenes and narration), places/routes/context/zones/branches.json (map), meta.json (language
and on-screen words), credits.json (images), geo.json and timeline.json (generated).

    npm run geo                                   # build the map for the places
    npm run check                                 # check story against data
    npm run vo -- --engine say --voice Samantha   # narration draft with a macOS voice (Turkish: --engine yazgi --voice male-01)
    npm run script                                # recording-script.md: every line with the file name to record it as
    npm run vo -- --engine recorded --dir recordings   # your own recordings (recordings/<scene id>-<n>.m4a|wav|aiff|mp3)
    npm run dev                                   # preview in Remotion Studio
    npm run render                                # out/master.mp4

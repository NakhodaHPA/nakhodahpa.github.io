# Nakhoda website

Serve this directory with `python3 -m http.server --bind 127.0.0.1 8000` and open
`http://127.0.0.1:8000`. The replay directory is built by the demo repository.
For local review, run `python3 ../demo/export-viewer.py replay` from this
directory. The release should use the viewer archive from the matching tagged
demo release. Keep the viewer code in the demo repository.

The site currently contains the draft teaser and links to the intended GitHub
destinations. Add the final manuscript and the approved result and robustness
segments of the teaser before publication.

## Build a Pages artifact

Download `nakhoda-replay.tar.gz` from the matching demo release and verify its
version and digest against the release manifest. Then run
`python3 build.py nakhoda-replay.tar.gz SHA256_VALUE dist`. Publish the contents
of `dist` as the Pages artifact once the authors approve the release. The
project site repository is `NakhodaHPA/nakhodahpa.github.io`.

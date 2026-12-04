# Nakhoda project page

Source of the project page for the paper "Weathering Traffic Storms: Lowering Cost and SLO
Violations of Cloud Services with the Nakhoda Autoscaler". The paper is under double-blind review.

Nakhoda is a Kubernetes autoscaler. It adds replicas on the request rate, the earliest signal of
a burst, and removes them on utilization, the signal that measures the work on the pods.

## What the page contains

The hero replays three runs that we measured on our cluster, one per controller. The Storm Lab
is a small model of HPA, FastHPA and Nakhoda that runs in the browser. The frontier chart shows
the result table of the paper for five services. The demo section links to a recorded run of the
local demo.

## Double-blind review

The page covers author names, affiliations and repository links until the visitor asks for them.
The identity data is stored encoded in `assets/data/identity.js` and is decoded in the browser
after the visitor chooses to see it. The plain source of this file stays outside this repository.

The cover is a courtesy for reviewers and it does not make the site anonymous. Anyone who looks
for the names can decode the file, and the commit history of a repository shows its authors.
Check the rules of the venue before the address of this page appears in a submission.

## Structure

A static site without a build step or a framework. It loads no resources from third parties.

```text
index.html                page content and the inline figures
assets/css/tokens.css     colors and fonts, shared with the demo dashboard and the teaser
assets/css/site.css       layout and components
assets/js/site.js         theme, identity cover, navigation
assets/js/logbook.js      replay of the three measured runs in the hero
assets/js/tick.js         one control period of Algorithm 1, step by step
assets/js/lab.js          Storm Lab, the model of three autoscalers
assets/js/frontier.js     cost and reliability frontiers
assets/data/              measured data as scripts, written by design/build_site_data.py
assets/fonts/             Libertinus Serif and IBM Plex (SIL Open Font License)
assets/video/             teaser, subtitles and poster
replay/                   recorded run of the local demo, exported from the demo repository
```

Preview it with `python3 -m http.server 8000` and open `http://127.0.0.1:8000`.

`index.html` loads the stylesheets and scripts with a version (`?v=1`). Raise it with every
change, so browsers do not combine a new page with cached old files.

## Data

`assets/data/fig1_runs.js` holds the per-second series of the three runs behind Fig. 1 of the
paper (web application, Huawei trace with timed bursts, target utilization of 50%).
`assets/data/frontier.js` holds the mean cost and violation rate of every controller and setting,
with the range across runs. Both come from the result tables of the paper with the selection
rules of its figure scripts.

## License

The site code is under the MIT License. The fonts are under the SIL Open Font License.

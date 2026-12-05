# Nakhoda

**Project page: [nakhodahpa.github.io](https://nakhodahpa.github.io/)**, with the teaser, the results and a demo that runs on your PC or laptop.

This repository holds the source of the project page for the paper "Weathering Traffic Storms: Lowering Cost and SLO Violations of Cloud Services with the Nakhoda Autoscaler", which is under double-blind review.

Nakhoda is a Kubernetes autoscaler. The default autoscaler, HPA, reacts to utilization, and utilization rises after a burst has begun. Operators therefore keep spare replicas for minutes after each burst. Nakhoda adds replicas when the request rate grows and removes them based on utilization, so it reacts early and releases idle replicas an order of magnitude faster than HPA.

![Replicas of FastHPA, HPA and Nakhoda over one run with timed bursts](assets/readme/main-figure.png)

*Huawei traffic with bursts on a web application, at a target of 50%. FastHPA reacts late, HPA holds its peak size for minutes, and Nakhoda follows the bursts.*

## Architecture

![Architecture of Nakhoda: Lookout, Anchor, decision engine and policy between observability and Kubernetes](assets/readme/architecture.png)

*The Lookout turns request growth into replicas with a capacity model, optionally with a calibrated forecast. The Anchor runs the scaling heuristics on utilization. The decision engine takes the larger of the two for scale-up and follows the Anchor for scale-down, and the policy stage writes the replica count to the Deployment.*

## Results

We compare Nakhoda with six autoscalers on a Kubernetes cluster, with five services and three production traces.

- With timed bursts, Nakhoda keeps violations at or below 5% on the five services.
- Where a baseline also meets this limit, we use 13 to 50% fewer pod-seconds than the cheapest one.
- When the capacity model requests half of the needed replicas, violations stay below 5%.

![Cost and violations of the autoscalers at several settings, per service](assets/readme/frontier.png)

*Cost and reliability Pareto frontiers, with timed bursts (top two rows) and benign traffic (bottom row). A point is one autoscaler at one setting; points toward the upper right are cheaper and more reliable.*

Preview the page locally with `python3 -m http.server 8000`. The site code is under the MIT License, and the fonts are under the SIL Open Font License.

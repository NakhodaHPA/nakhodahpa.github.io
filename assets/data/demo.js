window.NAKHODA_DEMO={
  "claim": "On a laptop, Nakhoda costs 26% less than HPA and has 32% fewer violations than FastHPA",
  "caption": "One recorded run of the local demo with three bursts in 15 minutes. HPA has the fewest violations in this run, because it still holds the replicas of the first burst when the next bursts arrive, and it pays the highest cost for them. The violation rates are far above those of the paper, since a burst more than triples the load on a few small pods.",
  "requirements": [
    ["Replay", "Python 3 and a browser. It needs about 1 MB and works offline."],
    ["Live cluster", "Docker with Linux containers, kubectl and Python 3. We tested it on an arm64 Mac with 14 CPUs and 8 GB of memory given to Docker, and about 6 GB of free disk space. The pods of the three controllers request 3.6 CPUs and 3.4 GB at their largest size."]
  ],
  "rows": [
    {"id": "hpa", "name": "HPA", "offered": 13324, "violations": 2927, "rate": 21.97, "pod_seconds": 4973},
    {"id": "fasthpa", "name": "FastHPA", "offered": 13324, "violations": 5717, "rate": 42.91, "pod_seconds": 2660},
    {"id": "nakhoda", "name": "Nakhoda", "offered": 13324, "violations": 3875, "rate": 29.08, "pod_seconds": 3679, "ours": true}
  ]
}
;

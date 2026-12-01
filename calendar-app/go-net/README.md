# Go network

`g170-b6c96-s175395328-d26788732.bin.gz` is a KataGo neural network (6 residual blocks, 96 channels, model version 8)
from KataGo's "g170" training run. GaryHub's Go computer uses it for the normal and smart levels (see `../go-net.js`
and `../go-think.js`).

- Source: https://katagoarchive.org/g170/neuralnets/g170-b6c96-s175395328-d26788732.bin.gz
- Size: 3,827,339 bytes
- SHA-256: `f57fddf4672364d385d6ab177364ab819810d1123e229cb2649c4f337a2160b1`
- Licence: the g170 networks are released under CC0 (public domain), per https://katagotraining.org/network_license/
  ("The oldest networks imported from prior runs ... belonging to the g170 run").
- KataGo itself (https://github.com/lightvector/KataGo) is MIT licensed, © David J Wu ("lightvector"). GaryHub does not
  include KataGo's code; `go-net.js` reads the published model format and computes the network in JavaScript.

Replace the file only together with `go-think.js` (which names it) and a release that records the new checksum.

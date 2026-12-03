---
title: "Mixture-of-Experts TimesNet"
description: "A two-stage GMM router sending sensor windows to operating-state-specific TimesNet reconstruction experts."
year: "2026"
order: 8
tags: ["PyTorch", "Python"]
featured: true
---

A pump that is starting, cleaning, or cruising produces three different kinds of normal. Routing each sensor window through a two-stage GMM to an operating-state-specific TimesNet reconstruction expert kept anomaly scores separated across regimes instead of blurring them behind one baseline.

Read the full engineering write-up in [When my model and factory alarms agreed on zero events](/blog/zero-overlap-pump-anomaly-detection), or inspect the public synthetic demo on [GitHub](https://github.com/srikresna/gmm-routed-timesnet-moe-for-pump-anomaly-detection).

#!/usr/bin/env python3
# Adapted from https://github.com/seeconever/motion-studio
# File: skills/motion-studio/scripts/motion.py
# Pinned commit: b9628049fbd71cc316b143e0f7120264e000cf0a (2026-12-23)
# MIT License, Copyright (c) 2026 seeconever (see skills/juice/LICENSE)
"""Read an animation track JSON file and report motion faults. No dependencies.

  motion.py track.json [--snap 0.25] [--slide 0.01] [--size 1.0] [--loop]

snap   a speed change inside one frame, as a share of the top speed of that track
slide  how far a contact may drift, as a share of --size (the subject's size in scene units)

"up" in the file (1 for y, 2 for z) names the axis that points up. A contact then drifts across the ground only: a foot that
lowers onto its sole or lifts off does not slide.
"degrees" names the tracks that hold angles: their loop may be 1 degree open. Four values are a unit quaternion, read as
degrees of turn; a full turn closes. "travels" names the tracks that cross the ground: they end where the next step starts,
so --loop checks their speed only.
"""
import argparse, json, math, sys


def sub(a, b):
    return [x - y for x, y in zip(a, b)]


def norm(a):
    return math.sqrt(sum(x * x for x in a))


def turned(quats):
    """Unit quaternions as degrees of turn. q and -q are one pose, so each sample keeps the sign of the one before."""
    out = []
    for q in quats:
        flip = out and sum(x * y for x, y in zip(q, out[-1])) < 0
        out.append([-x if flip else x for x in q])
    # a quaternion moves by half the angle, in radians
    return [[2 * math.degrees(x) for x in q] for q in out]


def is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("file")
    a.add_argument("--snap", type=float, default=0.25)
    a.add_argument("--slide", type=float, default=0.01)
    a.add_argument("--size", type=float, default=1.0)
    a.add_argument("--loop", action="store_true")
    o = a.parse_args()

    with open(o.file, encoding="utf-8") as fh:
        d = json.load(fh)

    fps, hits, bad = d["fps"], d.get("hits", []), 0
    if not is_num(fps) or fps <= 0:
        print(f"FAIL invalid fps: {fps}")
        sys.exit(1)
    tracks = d.get("tracks") or {}
    if not tracks:
        print("FAIL no tracks")
        sys.exit(1)
    up = d.get("up")
    if up is not None and (type(up) is not int or up not in (1, 2)):
        print(f"FAIL invalid up axis: {up}")
        sys.exit(1)
    degrees, travels = d.get("degrees", []), d.get("travels", [])
    near_hit = lambda t: any(abs(t - h) <= 2.5 / fps for h in hits)
    valid_tracks = set()

    for name, pos in tracks.items():
        if len(pos) < 2:
            print(f"\n{name}: FAIL, fewer than 2 samples")
            bad += 1
            continue
        if not all(isinstance(p, list) and p and all(is_num(x) for x in p) for p in pos) or len({len(p) for p in pos}) != 1:
            print(f"\n{name}: FAIL, invalid or inconsistent samples")
            bad += 1
            continue
        valid_tracks.add(name)
        is_turn = name in degrees and len(pos[0]) == 4
        if is_turn:
            pos = turned(pos)
        vel = [[x * fps for x in sub(pos[i + 1], pos[i])] for i in range(len(pos) - 1)]
        acc = [[x * fps for x in sub(vel[i + 1], vel[i])] for i in range(len(vel) - 1)]
        jerk = [norm(sub(acc[i + 1], acc[i])) * fps for i in range(len(acc) - 1)]
        top = max(map(norm, vel), default=0)
        noise, open_by = (0.01, 1) if name in degrees else (1e-5 * o.size, o.slide * o.size)
        print(f"\n{name}: top speed {top:.3g}/s, peak jerk {max(jerk, default=0):.3g}/s3")
        if max(norm(sub(p, pos[0])) for p in pos) <= noise:
            print("  does not move")
            continue
        # vel[i] covers frame i to i+1, so the change between vel[i] and vel[i+1] happens at frame i+1
        snaps = [((i + 1) / fps, norm(sub(vel[i + 1], vel[i])) / top) for i in range(len(vel) - 1)]
        snaps = [s for s in snaps if s[1] > o.snap and not near_hit(s[0])]
        if snaps:
            bad += 1
            worst = sorted(snaps, key=lambda s: -s[1])[:5]
            print("  FAIL sudden speed change:", ", ".join(f"{t:.2f}s ({v:.0%})" for t, v in worst))
        else:
            print("  ok   no surprise jumps")
        still = sum(norm(v) < top * 0.002 for v in vel) / len(vel)
        if still > 0.5:
            print(f"  note stands still {still:.0%} of the clip")
        if o.loop:
            end, end_vel = pos[-1], vel[-1]
            if is_turn and sum(x * y for x, y in zip(end, pos[0])) < 0:
                end, end_vel = [-x for x in end], [-x for x in end_vel]
            seam = norm(sub(vel[0], end_vel)) / top
            gap = norm(sub(end, pos[0]))
            ok = seam <= o.snap and (name in travels or gap <= open_by)
            bad += not ok
            print(f"  {'ok  ' if ok else 'FAIL'} loop seam: gap {gap:.3g}, speed change {seam:.0%}")

    for name, spans in d.get("contacts", {}).items():
        if name not in valid_tracks:
            print(f"\ncontact {name}: no valid track")
            bad += 1
            continue
        track = tracks[name]
        end_t = (len(track) - 1) / fps
        for lo, hi in spans:
            if not (is_num(lo) and is_num(hi)) or lo < 0 or hi < lo or hi > end_t + 1e-6:
                print(f"\ncontact {name} {lo}-{hi}s: FAIL, span outside track")
                bad += 1
                continue
            pts = track[math.ceil(lo * fps - 1e-6): math.floor(hi * fps + 1e-6) + 1]
            if len(pts) < 2:
                print(f"\ncontact {name} {lo}-{hi}s: FAIL, fewer than 2 samples in span")
                bad += 1
                continue
            if up is not None:
                pts = [p[:up] + p[up + 1:] for p in pts]
            drift = max(norm(sub(p, pts[0])) for p in pts)
            ok = drift <= o.slide * o.size
            bad += not ok
            print(f"\ncontact {name} {lo}-{hi}s: {'ok' if ok else 'FAIL'}, drift {drift:.3g} (limit {o.slide * o.size:.3g})")

    print(f"\n{'PASS' if not bad else f'{bad} problem(s)'}")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()

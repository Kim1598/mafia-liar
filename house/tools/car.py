# 차고에 세우는 '윤슬 하이퍼카': car_prep.py 가 줄여 둔 부품을 모아 한 대로 만든다 (앞 = +z)
import os
from furn1 import *
CP = os.environ.get('CAR', os.environ.get('CLOTH', '.') + '/../carw/car.npz')
if os.path.exists(CP):
    Q = np.load(CP)
    def crease(V, F, ang=34):   # 각이 진 곳은 날카롭게, 완만한 곳은 매끈하게 (삼각형마다 꼭짓점을 따로)
        n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); u = nz(n); c = F.ravel(); f = np.repeat(np.arange(len(F)), 3); o = np.argsort(c, kind='stable'); st = np.searchsorted(c[o], np.arange(len(V) + 1)); dg = np.diff(st); N = np.zeros((len(c), 3)); k = np.cos(np.radians(ang)); mx = dg.max()
        for j in range(mx): ok = j < dg[c]; g = f[o[np.minimum(st[c] + j, len(o) - 1)]]; w = ok & ((u[g] * u[f]).sum(1) > k); N += np.where(w[:, None], n[g], 0)
        return V[c], nz(N), np.arange(len(c)).reshape(-1, 3)
    Y = lambda p: np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)
    m = model('car', '윤슬 하이퍼카', '차', big=1)
    def part(n, sl, M=None, mirror=False, T=None, ang=34):
        V, F = Q[n + '_v'].astype(float), Q[n + '_f']
        if T is not None: V = V * (A(-1, 1, 1) if mirror else 1) + A(*T)
        elif mirror: V = V * A(-1, 1, 1)
        if mirror: F = F[:, ::-1]
        P, N, I = crease(V, F, ang); m.add(sl, Y(P), Y(N), np.stack([P[:, 1], P[:, 0]], 1), I)
    paint = m.slot('paint', tint='#8fb3a3', r=.30, m=.45, co=1, edit='차체'); low = m.slot('lower', tint='#4a2320', r=.34, m=.3, co=1, edit='아랫부분'); wh = m.slot('wheel', tint='#b58a57', r=.26, m=1, edit='휠'); gl_ = m.slot('glass', tint='#1b2a28', r=.03, k=5, th=.42); gp = m.slot('gloss', tint='#0c0d0e', r=.08, co=1); ca = m.slot('carbon', tint='#18181a', r=.38, co=.5); na = m.slot('nacre', tint='#e3ebe2', r=.16, m=.25, co=1, edit='자개'); go = m.slot('line', tint='#c79c5c', r=.2, m=1, edit='금선'); se = m.slot('seat', 'leather', tint='#5b2c24', edit='시트'); pa = m.slot('pad', 'leather', tint='#d9cbb2', edit='시트 안쪽'); dk = m.slot('dark', tint='#1c1a19', r=.6); wl = m.slot('ledw', tint='#dfe8f4', k=3, e=0, ec='#e9f1ff', own=5); rl = m.slot('ledr', tint='#ff3a24', k=3, e=0, ec='#ff2a14', own=3)
    for n in ('rear_clam', 'front_clam', 'mirrors'): part(n, paint, ang=28)
    part('lower', low, ang=30); part('canopy', gl_, ang=60); part('canopy_trim', gp); part('tail_lattice', go); part('tub', dk); part('seat_shell', ca); part('seat_pads', se); part('line_body', go); [part(n, na) for n in ('nacre_0', 'nacre_1', 'nacre_2')]
    for mi in (False, True): part('door_skin', paint, mirror=mi, ang=28); part('nacre_door', na, mirror=mi); part('line_door', go, mirror=mi); part('door_lower', low, mirror=mi); part('door_card', pa, mirror=mi)
    for n, s in dict(lamp_blade=wl, lamp_ring=wl, lamp_lens=gl_, lamp_tray=dk, hood_vent=ca, side_vent=ca, nose_duct=dk, nose_blade=go, splitter=ca, skirt=ca, mirror_glass='chrome', channel=ca, side_intake=ca, diffuser=ca, tail_wall=dk, tail_light=rl, eave=paint, exhaust='steel', dash=dk, console=pa, dash_blade=go, steer_rim=se, arch_liner=dk, cowl_cover=dk).items(): part(n, s)
    ty = m.slot('tyre', 'rubber'); cal = m.slot('caliper', tint='#9a2f1f', r=.35, co=1, edit='브레이크')
    for n, x, y, z, d, w, rim in (('wheel_front', .826, -1.150, .330, .660, .270, .542), ('wheel_rear', .839, 1.650, .367, .734, .345, .600)):
        for s in (1, -1):
            part(n, wh, mirror=s < 0, T=(s * x, y, z), ang=40)
            with m.at(s * x, z, -y, rz=90):   # 바퀴 축을 눕힌다
                R, r, h = d / 2, rim / 2, w / 2; m.lathe(ty, [(r - .012, -h + .02), (r + .010, -h + .004), (R - .045, -h), (R - .016, -h + .014), (R, -h + .05), (R, -h * .5), (R - .008, -h * .5 + .004), (R - .008, -h * .5 + .014), (R, -h * .5 + .018), (R, -.012), (R - .008, -.008), (R - .008, .008), (R, .012), (R, h * .5 - .018), (R - .008, h * .5 - .014), (R - .008, h * .5 - .004), (R, h * .5), (R, h - .05), (R - .016, h - .014), (R - .045, h), (r + .010, h - .004), (r - .012, h - .02)][::1], seg=44, crease=30)
                m.lathe('steel', [(.07, -.015), (.19, -.015), (.19, .015), (.07, .015)], seg=36); m.box(cal, -.205, -.115, -.045, .045, -.085, .085, r=.012, n=2)
    m.light(0, .42, 2.25, col=(.86, .92, 1), p=.35, r=5)

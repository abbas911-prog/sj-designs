"""26 Dec 2026: tools/page2/build.py makes a small cover picture beside each design film (vid/<no>.jpg), for the row of videos on the customer
page. run: python3 tests/t_poster.py   (needs ffmpeg, as the job has it)"""
import os, sys, subprocess, tempfile, importlib.util
HERE = os.path.dirname(os.path.abspath(__file__)); bad = []
spec = importlib.util.spec_from_file_location('page2_build', os.path.join(HERE, '..', 'tools', 'page2', 'build.py')); B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
def ok(c, name):
    print(('  ok   ' if c else '  BAD  ') + name)
    if not c: bad.append(name)
with tempfile.TemporaryDirectory() as t:
    mp4, jpg = os.path.join(t, '1.mp4'), os.path.join(t, '1.jpg')
    subprocess.run([B._ffmpeg(), '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=720x1280:rate=25:duration=5', '-pix_fmt', 'yuv420p', mp4], check=True, timeout=120)
    ok(B._poster(mp4, jpg) is True and os.path.getsize(jpg) > 1500, 'a film gets its cover picture')
    try:
        from PIL import Image
        ok(Image.open(jpg).size == (300, 534), 'the cover is 300 px wide, the film\'s own shape')
    except ImportError: pass
    ok(B._poster(mp4, jpg) is False, 'a film that has its cover is left alone')
    os.utime(mp4, (os.path.getmtime(jpg) + 5, os.path.getmtime(jpg) + 5)); ok(B._poster(mp4, jpg) is True, 'a film made again gets a new cover')
    x = os.path.join(t, 'x.mp4'); open(x, 'wb').write(b'not a film')
    ok(B._poster(x, os.path.join(t, 'x.jpg')) is False and not os.path.exists(os.path.join(t, 'x.jpg')), 'a broken film: no cover, and the job goes on')
print('\n%d failed' % len(bad)); sys.exit(1 if bad else 0)

"""Where a job reads its request (25 Dec 2026). The repo is public, so its job logs can be read by anyone with a GitHub account, and GitHub prints
every `env:` value of a step in that log. The request (customer, prices) and its signature must therefore NEVER be put in `env:`, in `run:` or printed:
they are read here from the file GitHub gives the job. REQ / SIG in the environment are for the tests on this machine only."""
import json, os

def read():
    if os.environ.get('REQ'): return os.environ['REQ'], os.environ.get('SIG', '')
    with open(os.environ['GITHUB_EVENT_PATH'], encoding='utf-8') as f: i = json.load(f).get('inputs') or {}
    return i.get('req') or '', i.get('sig') or ''

def brief(res):
    """What the log may say: worked or not, nothing about the sale. The full answer is in jobs/<id>.json, where the app reads it."""
    return 'job %s: %s' % (res.get('id'), 'ok' if res.get('ok') else 'NOT ok')

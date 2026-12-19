"""Messages de progression lus par Minima Studio : une ligne JSON par événement sur stdout."""
import json, sys, time

# Windows : sans ça, l'exécutable écrit en cp1252 et l'app (qui lit de l'UTF-8) s'arrête au premier accent,
# ce qui fait planter le moteur (« OSError: [Errno 22] Invalid argument »). On force l'UTF-8.
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass

_quiet = False

def set_quiet(q):
    global _quiet
    _quiet = q

def emit(kind, **kw):
    kw['type'] = kind
    kw['t'] = round(time.time(), 3)
    # ensure_ascii : messages 100 % ASCII (accents échappés), lisibles quel que soit l'encodage.
    sys.stdout.write(json.dumps(kw, ensure_ascii=True) + '\n')
    sys.stdout.flush()

def step(name, pct=None, msg=None):
    emit('step', step=name, pct=pct, msg=msg)

def log(msg):
    emit('log', msg=msg)

def warn(msg):
    emit('warning', msg=msg)

"""Download the four named motion trials to the current working directory."""

from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

rev = "09a07f54f3bbb58797325f009282d0b2048a2871"
base = f"https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/{rev}/data"
hashes = {
    "07_01": "f8d82ea6ed1aab0cb7d9ee680f476b65471e2322e1da84add8a8527a2cb0b9a2",
    "08_01": "4e6cc1e0aa8b6b112be25b6aab5db8f176094181280b2c8ebcf903ede66e6e98",
    "18_08": "b57e6ba15cf2bde4e6e4233da53425dde6d91952fb2bff17a89c5fce18a1a0ce",
    "19_08": "ec71249b3b3315325a57268e3d26b8b06fc895007573d60b78a9805e3295b845",
}
for trial, expected in hashes.items():
    dest = Path(f"{trial}.bvh")
    url = f"{base}/0{trial[:2]}/{dest.name}"
    if dest.exists():
        data = dest.read_bytes()
    else:
        with urlopen(url, timeout=30) as stream:
            data = stream.read(2_000_000)
    if sha256(data).hexdigest() != expected:
        raise ValueError(f"Unexpected contents for {dest.name}")
    if not dest.exists():
        dest.write_bytes(data)
    print(f"Verified {dest.name}")

"""Make the pair of keys for phone notifications:  python -m scripts.vapid_keys   (paste the two lines into .env)"""

import base64

from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def make() -> tuple[str, str]:
    k = ec.generate_private_key(ec.SECP256R1())
    public = k.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
    return _b64(k.private_numbers().private_value.to_bytes(32, "big")), _b64(public)


if __name__ == "__main__":
    private, public = make()
    print(f"VAPID_PRIVATE_KEY={private}\nVAPID_PUBLIC_KEY={public}")

#!/usr/bin/env python3
"""
Скрипт для генерации VAPID ключей при первом запуске
Сохраняет ключи в volume для постоянного хранения
"""
import os
import base64
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from pathlib import Path

KEYS_FILE = Path("/app/.vapid_keys")
ENV_FILE = Path("/app/.env")


def generate_vapid_keys():
    """Генерирует VAPID ключи"""
    private_key = ec.generate_private_key(ec.SECP256R1())
    public_key = private_key.public_key()

    private_bytes = private_key.private_bytes(
        encoding=serialization.Encoding.DER,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption()
    )
    public_bytes = public_key.public_bytes(
        encoding=serialization.Encoding.DER,
        format=serialization.PublicFormat.SubjectPublicKeyInfo
    )

    private_key_b64 = base64.urlsafe_b64encode(private_bytes).decode('utf-8').rstrip('=')
    public_key_b64 = base64.urlsafe_b64encode(public_bytes).decode('utf-8').rstrip('=')

    return public_key_b64, private_key_b64


def save_to_file(public_key, private_key):
    """Сохраняет ключи в файл"""
    with open(KEYS_FILE, 'w') as f:
        f.write(f"VAPID_PUBLIC_KEY={public_key}\n")
        f.write(f"VAPID_PRIVATE_KEY={private_key}\n")
    print(f"✅ VAPID keys saved to {KEYS_FILE}")


def load_from_file():
    """Загружает ключи из файла"""
    if not KEYS_FILE.exists():
        return None, None

    with open(KEYS_FILE) as f:
        content = f.read()
        lines = content.strip().split('\n')
        public_key = None
        private_key = None
        for line in lines:
            if line.startswith("VAPID_PUBLIC_KEY="):
                public_key = line.split("=")[1]
            elif line.startswith("VAPID_PRIVATE_KEY="):
                private_key = line.split("=")[1]
        return public_key, private_key


def main():
    # Проверяем, есть ли уже ключи
    public_key, private_key = load_from_file()

    if public_key and private_key:
        print("✅ VAPID keys already exist, reusing")
        print(f"   Public key: {public_key[:30]}...")
        return

    # Генерируем новые ключи
    print("🔑 Generating new VAPID keys...")
    public_key, private_key = generate_vapid_keys()
    save_to_file(public_key, private_key)

    print(f"✅ VAPID keys generated successfully")
    print(f"   Public key: {public_key[:30]}...")
    print(f"   Private key: {private_key[:30]}...")


if __name__ == "__main__":
    main()
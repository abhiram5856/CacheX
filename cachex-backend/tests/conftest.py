import pytest
from fastapi.testclient import TestClient

from app import engine
from app.main import app


def pytest_collection_modifyitems(config, items):
    """Integration tests need the real jar; fail loudly with a helpful message."""
    if not engine.jar_present():
        pytest.exit(
            "cachex.jar not found. Run 'mvn package -DskipTests' in cachex-algorithms/ "
            "or set CACHEX_JAR to its path.",
            returncode=2,
        )


@pytest.fixture(scope="session")
def client():
    return TestClient(app)

import importlib.util
from pathlib import Path
import unittest

from shapely.geometry import box
from shapely.strtree import STRtree

path = Path(__file__).resolve().parents[1] / "scripts" / "build-territorial-infrastructure.py"
spec = importlib.util.spec_from_file_location("territorial", path)
territorial = importlib.util.module_from_spec(spec)
spec.loader.exec_module(territorial)


class GeoreferencingTest(unittest.TestCase):
    def test_point_inside_shared_boundary_outside_and_absent(self):
        tree = STRtree([box(-44.2, -22.6, -44.1, -22.5), box(-44.1, -22.6, -44, -22.5)])
        codes = ["A", "B"]
        self.assertEqual(territorial.locate(tree, codes, "-44.15", "-22.55")[0], "A")
        self.assertEqual(territorial.locate(tree, codes, "-44.1", "-22.55")[1], "limite_ambiguo")
        self.assertEqual(territorial.locate(tree, codes, "-44.2", "-22.55")[1], "limite_ambiguo")
        self.assertEqual(territorial.locate(tree, codes, "-44.25", "-22.55")[1], "fora_do_recorte")
        self.assertEqual(territorial.locate(tree, codes, "", "-22.55")[1], "sem_coordenada")

    def test_address_match_requires_complete_key(self):
        self.assertEqual(territorial.address_key("Av. São João", "001", "27200-010"), ("SAO JOAO", "1", "27200010"))
        self.assertIsNone(territorial.address_key("São João", "S/N", "27200-010"))


if __name__ == "__main__":
    unittest.main()

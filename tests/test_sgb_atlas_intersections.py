import importlib.util
import json
import unittest
from pathlib import Path

from shapely.geometry import box
from shapely.ops import unary_union

SPEC = importlib.util.spec_from_file_location(
    "sgb_intersections", Path(__file__).resolve().parents[1] / "scripts" / "sgb-atlas-intersections.py"
)
module = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(module)


class Intersections(unittest.TestCase):
    def test_duplicate_classes_are_unioned_and_cross_overlap_is_distinguished(self):
        area = box(0, 0, 10, 10)
        duplicate = box(-5, 0, 5, 10)
        values = module.intersection_summary(area, {
            "low": unary_union([duplicate, duplicate]),
            "high": box(4, 0, 7, 10),
        })
        self.assertEqual(values, {
            "classifiedM2": 70, "withoutClassM2": 30, "overlapM2": 10,
            "classM2": {"low": 50, "high": 30},
        })

    def test_outside_or_touching_is_unclassified(self):
        values = module.intersection_summary(box(0, 0, 10, 10), {"high": box(10, 0, 20, 10)})
        self.assertEqual(values["classifiedM2"], 0)
        self.assertEqual(values["withoutClassM2"], 100)

    def test_rejects_invalid_polygon(self):
        with self.assertRaises(ValueError):
            module.polygon({"type": "Polygon", "coordinates": [[(0, 0), (1, 1), (1, 0), (0, 1), (0, 0)]]})

    def test_published_aggregates_preserve_codes_and_area_bounds(self):
        root = Path(__file__).resolve().parents[1]
        derived = json.loads((root / "public" / "data" / "geografia" / "volta-redonda-sgb-suscetibilidade-2017.json").read_text(encoding="utf-8"))
        atlas = json.loads((root / "src" / "data" / "volta-redonda-atlas-integrado-2022.json").read_text(encoding="utf-8"))
        self.assertEqual(derived["metricCrs"], 31983)
        for scope in ("neighborhoods", "sectors"):
            self.assertEqual(set(derived[scope]), {row["code"] for row in atlas[scope]})
            for territory in derived[scope].values():
                area = territory["areaM2"]
                self.assertGreater(area, 0)
                for topic in ("flood", "mass"):
                    row = territory[topic]
                    self.assertAlmostEqual(row["classifiedM2"] + row["withoutClassM2"], area, delta=0.021)
                    self.assertAlmostEqual(sum(row["classM2"].values()), row["classifiedM2"] + row["overlapM2"], delta=0.031)
                    self.assertTrue(all(0 <= amount <= area + 0.01 for amount in row["classM2"].values()))


if __name__ == "__main__":
    unittest.main()

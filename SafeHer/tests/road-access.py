"""Run with python3 tests/road-access.py. No PBF or third-party packages needed."""
import runpy
from pathlib import Path
import unittest

graph = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'scripts' / 'build-streets.py'))
directions = graph['directions']
foot, motorcycle, car = (graph[name] for name in ['FOOT', 'BIKE', 'CAR'])

class RoadAccess(unittest.TestCase):
    def test_expressway(self):
        for tags in ({'highway':'motorway'}, {'highway':'trunk', 'motorroad':'yes'},
                     {'highway':'primary', 'expressway':'yes'}):
            tags.update(access='yes', motor_vehicle='yes')
            self.assertEqual(directions(tags)[0], car)
            tags.update(motorcycle='yes')
            self.assertEqual(directions(tags)[0], car | motorcycle)

    def test_paths(self):
        self.assertEqual(directions({'highway':'footway', 'access':'yes'}), (foot,foot))
        self.assertEqual(directions({'highway':'primary', 'foot':'no', 'motorcycle':'no'}), (car,car))
        self.assertEqual(directions({'highway':'residential', 'access':'private'}), (0,0))

    def test_direction(self):
        self.assertEqual(directions({'highway':'primary','oneway':'yes'}), (7,foot))
        self.assertEqual(directions({'highway':'primary','oneway:motor_vehicle':'-1'}), (foot,7))
        self.assertEqual(directions({'highway':'primary','motorcycle:forward':'no'}), (foot|car,7))

if __name__ == '__main__':
    unittest.main()

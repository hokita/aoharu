import unittest

import numpy as np

from fixture_points import fixture, turned
from rider.rig import anatomy_joints
from trellis_rider.landmarks import find_joints
from trellis_rider.orient import normalising_matrix

TOLERANCE = 0.06


def placed_fixture(yaw):
    points, joints = fixture()
    points = turned(points, yaw)
    joints = {name: turned(point[None, :], yaw)[0] for name, point in joints.items()}
    matrix = normalising_matrix(points)
    place = lambda p: p @ matrix[:3, :3].T + matrix[:3, 3]
    return place(points), {name: place(point) for name, point in joints.items()}


class FindJointsTest(unittest.TestCase):
    def test_every_rig_joint_lands_near_where_the_body_was_built(self):
        points, expected = placed_fixture(180)
        found = find_joints(points)
        self.assertEqual(set(found), set(anatomy_joints()))
        misses = {
            name: round(float(np.linalg.norm(np.array(found[name]) - point)), 3)
            for name, point in expected.items()
            if np.linalg.norm(np.array(found[name]) - point) > TOLERANCE
        }
        self.assertEqual(misses, {})

    def test_left_is_plus_x(self):
        points, _ = placed_fixture(0)
        found = find_joints(points)
        self.assertGreater(found['hand_tip.L'].x, 0.2)
        self.assertLess(found['hand_tip.R'].x, -0.2)


if __name__ == '__main__':
    unittest.main()

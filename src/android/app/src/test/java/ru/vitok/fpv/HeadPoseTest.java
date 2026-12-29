package ru.vitok.fpv;

/** Plain JVM checks with no Android runtime or test framework dependency. */
public final class HeadPoseTest {
    public static void main(String[] args) {
        int cases = 0;
        for (int turns = 0; turns < 4; turns++)
            for (int heading : new int[]{-179,-90,-30,0,45,90,178})
                for (int pitch : new int[]{-89,-40,0,25,89})
                    for (int roll : new int[]{-70,-10,0,20,60}) {
                        verify(turns, Math.toRadians(heading), Math.toRadians(pitch), Math.toRadians(roll));
                        cases++;
                    }
        for (int turns : new int[]{1,3}) {
            verifyFilter(turns, true);
            verifyFilter(turns, false);
        }
        System.out.println("HeadPose: " + cases + " rotation and " + cases + " gravity poses, 4 filters passed");
    }

    private static void verify(int turns, double h, double p, double r) {
        // World east, north, up. The display is rotated in its own plane
        // relative to the natural portrait sensor axes.
        double[] forward = {Math.sin(h)*Math.cos(p), Math.cos(h)*Math.cos(p), Math.sin(p)};
        double[] right = {Math.cos(h), -Math.sin(h), 0};
        double[] up = {-Math.sin(h)*Math.sin(p), -Math.cos(h)*Math.sin(p), Math.cos(p)};
        double angle = turns * Math.PI / 2 - r;
        float[] matrix = new float[9];
        for (int i = 0; i < 3; i++) {
            matrix[3*i] = (float) (right[i]*Math.cos(angle) + up[i]*Math.sin(angle));
            matrix[3*i+1] = (float) (-right[i]*Math.sin(angle) + up[i]*Math.cos(angle));
            matrix[3*i+2] = (float) -forward[i];
        }
        float[] result = new float[3];
        HeadPose.fromMatrix(matrix, turns, result);
        if (Math.abs(result[0]-h) > 1e-5 || Math.abs(result[1]-p) > 1e-5 || Math.abs(result[2]-r) > 1e-5)
            throw new AssertionError("Wrong orientation in display rotation " + turns);

        float[] gravity = {9.81f * matrix[6], 9.81f * matrix[7], 9.81f * matrix[8]};
        if (!HeadPose.fromGravity(gravity, new float[3], 0, true, turns, result) ||
                result[0] != 0 || Math.abs(result[1]-p) > 1e-5 || Math.abs(result[2]-r) > 1e-5)
            throw new AssertionError("Wrong tilt in display rotation " + turns);
    }

    private static void verifyFilter(int turns, boolean raw) {
        float[] filtered = new float[3], result = new float[3];
        float sign = turns == 1 ? 1 : -1;
        // Phone top at user's left or right. Right ear down and chin up.
        float[] neutral = {sign*9.81f, 0, 0};
        float[] leaned = {sign*8, sign*4, -4};
        HeadPose.fromGravity(neutral, filtered, 0, raw, turns, result);
        HeadPose.fromGravity(leaned, filtered, .01f, raw, turns, result);
        if (result[1] <= 0 || result[2] <= 0 || result[1] > .2 || result[2] > .2)
            throw new AssertionError("Unfiltered or reversed tilt");
        for (int i = 0; i < 100; i++)
            HeadPose.fromGravity(leaned, filtered, .01f, raw, turns, result);
        if (result[1] < .4 || result[2] < .45)
            throw new AssertionError("Tilt filter failed to settle");
        if (HeadPose.fromGravity(new float[3], filtered, .01f, raw, turns, result))
            throw new AssertionError("Accepted an invalid sample");
    }
}

package ru.vitok.fpv;

/** Android's row-major sensor matrix transforms natural device axes to world axes. */
final class HeadPose {
    private HeadPose() {}

    static void fromMatrix(float[] m, int quarterTurns, float[] angles) {
        // The user is facing through the phone's back, along its negative Z axis.
        // World Z points up. Heading increases clockwise from the sensor's +Y.
        angles[0] = (float) Math.atan2(-m[2], -m[5]);
        tilt(m[6], m[7], m[8], quarterTurns, angles);
    }

    static boolean fromGravity(float[] values, float[] filtered, float dtSeconds,
                               boolean raw, int quarterTurns, float[] angles) {
        // Accelerometers at rest measure the same vertical as matrix row 3.
        // They cannot sense a turn about that axis: the game steers by roll.
        double magnitude = Math.hypot(values[0], Math.hypot(values[1], values[2]));
        if (!(magnitude > 3 && magnitude < 20)) return false;
        // Use elapsed time rather than a fixed sample count. TYPE_GRAVITY
        // already includes filtering, whereas raw acceleration needs more.
        float weight = dtSeconds <= 0 || dtSeconds > .5f ? 1 :
                (float) -Math.expm1(-dtSeconds / (raw ? .075 : .025));
        for (int i = 0; i < 3; i++) filtered[i] += weight * (values[i] - filtered[i]);
        angles[0] = 0;
        tilt(filtered[0], filtered[1], filtered[2], quarterTurns, angles);
        return true;
    }

    private static void tilt(float x, float y, float z, int quarterTurns, float[] angles) {
        angles[1] = (float) Math.atan2(-z, Math.hypot(x,y));
        // Project both visible screen axes onto world Z. A right tilt lowers
        // screen-right, regardless of which side holds the phone's top edge.
        float rightZ, topZ;
        switch (quarterTurns) {
            case 1: rightZ = -y; topZ =  x; break;
            case 2: rightZ = -x; topZ = -y; break;
            case 3: rightZ =  y; topZ = -x; break;
            default: rightZ = x; topZ = y;
        }
        angles[2] = (float) Math.atan2(-rightZ, topZ);
    }
}

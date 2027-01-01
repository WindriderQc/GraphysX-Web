// Compile /platform:x86 next to the archived TV3D65.dll. No mesh or graphics device.
using System;
using System.ComponentModel;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;

internal static class FlightProbe
{
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr LoadLibraryExW(string filename, IntPtr file, uint flags);
    [DllImport("kernel32.dll", CharSet = CharSet.Ansi, ExactSpelling = true, SetLastError = true)]
    static extern IntPtr GetProcAddress(IntPtr library, string name);
    [DllImport("kernel32.dll")] static extern uint SetErrorMode(uint mode);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate IntPtr Construct(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void Angles(IntPtr self, int unit);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void Axis(IntPtr self, ref float q, ref float axis, float angle);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void Product(IntPtr self, ref float output, ref float a, ref float b);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void Matrix(IntPtr self, ref float output, ref float q);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void Destroy(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void YawPitchRoll(IntPtr self, ref float q, float yaw, float pitch, float roll);
    static IntPtr library;
    static T Api<T>(string name) where T : class {
        var address = GetProcAddress(library, name);
        if (address == IntPtr.Zero) throw new EntryPointNotFoundException(name);
        return (T)(object)Marshal.GetDelegateForFunctionPointer(address, typeof(T));
    }
    static IntPtr New(string name) {
        var p = Marshal.AllocHGlobal(16);
        Marshal.Copy(new byte[16], 0, p, 16);
        return Api<Construct>("??0" + name + "@@QAE@XZ")(p);
    }
    static void Main(string[] args) {
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        SetErrorMode(3);
        library = LoadLibraryExW(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "TV3D65.dll"), IntPtr.Zero, 0x900);
        if (library == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        var engine = New("CTVEngine");
        var math = New("CTVMathLibrary");
        Api<Angles>("?SetAngleSystem@CTVEngine@@QAEXW4cCONST_TV_ANGLE@@@Z")(engine, 1);
        if (args.Length == 1 && args[0] == "atmel") {
            var angles = Api<YawPitchRoll>("?TVQuaternionRotationYawPitchRoll@CTVMathLibrary@@QAEXPAUcTV_3DQUATERNION@@MMM@Z");
            var sample = new float[4];
            foreach (int n in new[]{0, 20, 45, 90, 120, 180, 240, 270, 360}) {
                angles(math, ref sample[0], n, n, n);
                Console.WriteLine("{0} {1:R} {2:R} {3:R} {4:R}", n, sample[0], sample[1], sample[2], sample[3]);
            }
        } else {
            var axis = Api<Axis>("?TVQuaternionRotationAxis@CTVMathLibrary@@QAEXPAUcTV_3DQUATERNION@@PAUcTV_3DVECTOR@@M@Z");
            var product = Api<Product>("?TVQuaternionMultiply@CTVMathLibrary@@QAEXPAUcTV_3DQUATERNION@@00@Z");
            var matrix = Api<Matrix>("?TVMatrixRotationQuaternion@CTVMathLibrary@@QAEXPAUcTV_3DMATRIX@@PAUcTV_3DQUATERNION@@@Z");
            var normal = Api<Product>("?TVVec3TransformNormal@CTVMathLibrary@@QAEXPAUcTV_3DVECTOR@@0PAUcTV_3DMATRIX@@@Z");
            var x = new float[]{1,0,0};
            var z = new float[]{0,0,1};
            var m = new float[16];
            var a = new float[3];
            var delta = new float[4];
            // ManagePlaneInput samples both axes before either rotation. Use a synthetic millisecond clock.
            foreach (int steps in new[]{1, 60}) {
                var q = new float[]{0,0,0,1};
                for (int i=0; i<steps; i++) {
                    matrix(math, ref m[0], ref q[0]);
                    foreach (var v in new[]{z,x}) {
                        normal(math, ref a[0], ref v[0], ref m[0]);
                        axis(math, ref delta[0], ref a[0], (float)((v==z ? .9 : .4)*Math.PI/180*1000/steps));
                        product(math, ref q[0], ref q[0], ref delta[0]);
                    }
                }
                Console.WriteLine("{0} {1:R} {2:R} {3:R} {4:R}", steps, q[0], q[1], q[2], q[3]);
            }
        }
        Api<Destroy>("??1CTVMathLibrary@@QAE@XZ")(math);
        Marshal.FreeHGlobal(math);
        Api<Destroy>("??1CTVEngine@@QAE@XZ")(engine);
        Marshal.FreeHGlobal(engine);
    }
}

// Compile with .NET Framework csc and run against an unmodified Suzanne2.xml.
// This projection preserves the C++/CLI Scene3D and Obj3D XML names and defaults.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Xml.Serialization;

public class Vec3D
{
    [XmlAttribute("x")] public float x;
    [XmlAttribute("y")] public float y;
    [XmlAttribute("z")] public float z;
}

public class Obj3D
{
    [XmlAttribute("Type")] public int Type;
    [XmlAttribute("Geom")] public int Geom;
    [XmlAttribute("Name")] public string Name;
    public Vec3D Pos = new Vec3D();
    public Vec3D Rot = new Vec3D();
    public Vec3D Scale = new Vec3D { x = 1, y = 1, z = 1 };
    [XmlAttribute("Enabled")] public bool bEnable = true;
    [XmlAttribute] public float Masse;
    [XmlAttribute] public bool MeshControlled;
    [XmlAttribute("NewtonMat")] public int physMat;
    public string PathToMesh;
    public string TextureName;
}

public class Scene3D
{
    public string ActionsHeader;
    public string filepathASCII;
    public int mapSize;
    public List<Obj3D> ObjList = new List<Obj3D>();
    public List<Vec3D> ringPosList = new List<Vec3D>();
}

internal static class SuzanneLoaderProbe
{
    private static void Print(string label, XmlSerializer serializer, string xml)
    {
        var scene = (Scene3D)serializer.Deserialize(new StringReader(xml));
        foreach (var item in scene.ObjList)
            Console.WriteLine("{0},{1},{2},{3},{4},{5},{6},{7},{8},{9}", label, item.Name,
                item.Type, item.Geom, item.Masse, item.MeshControlled, item.physMat, item.Pos.x, item.Pos.y, item.Pos.z);
    }

    private static void Main(string[] args)
    {
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        var xml = File.ReadAllText(args[0]);
        var serializer = new XmlSerializer(typeof(Scene3D));
        Console.WriteLine("input,name,type,geom,mass,controlled,material,x,y,z");
        Print("original", serializer, xml);
        // Positive control in memory only. The archived document is never rewritten.
        Print("uppercase", serializer, xml.Replace(" masse=", " Masse="));
    }
}

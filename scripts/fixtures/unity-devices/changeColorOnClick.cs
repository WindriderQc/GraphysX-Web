using System.Collections;
using System.Collections.Generic;
using UnityEngine;


public class changeColorOnClick : MonoBehaviour
{

    Renderer r;


    void Start()
    {
       
        r = this.GetComponent<Renderer>();

  
    }

    // Update is called once per frame
    void Update()
    {
       // r.material.color = Color.green;
    }

    void OnMouseDown()
    {
        SetGreen();
    }
    void OnMouseUp()
    {
        SetRed();
    }

    public void SetGreen()
    {
        r.material.color = Color.blue;
        r.material.SetColor("_EmissionColor", Color.blue);
    }

    public void SetRed()
    {
        r.material.color = Color.red;
        r.material.SetColor("_EmissionColor", Color.red);
    }


   
}
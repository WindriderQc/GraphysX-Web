using System.Collections;
using System.Collections.Generic;
using UnityEngine;

public class linkWithTrigger : MonoBehaviour {

    Renderer r;

    // Use this for initialization
    void Start () {

        r = this.GetComponent<Renderer>();
    }
	
	// Update is called once per frame
	void Update () {

        if (this.transform.parent.gameObject.GetComponent<ArduinoComm>().bConnected)
        {
            SetGreen();
        }
        else
        {
            SetRed();
        }
    }

    public void SetGreen()
    {
        r.material.color = Color.green;
        r.material.SetColor("_EmissionColor", Color.green);
    }

    public void SetRed()
    {
        r.material.color = Color.red;
        r.material.SetColor("_EmissionColor", Color.red);
    }
}
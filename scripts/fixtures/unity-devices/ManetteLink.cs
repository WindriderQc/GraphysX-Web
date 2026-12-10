using System.Collections;
using System.Collections.Generic;
using UnityEngine;



public class ManetteLink : MonoBehaviour {

    public bool isButton = false;
    public bool isLeftJoystick = false;
    public string ButtonName;
  
    private Vector3 startPos;
    private MeshRenderer mr;

    // Use this for initialization
    void Start () {
        mr = GetComponent<MeshRenderer>();
        startPos = transform.position;
	}
	
	// Update is called once per frame
	void Update () {
        if(isButton)
        {
            mr.enabled = Input.GetButton(ButtonName);
        }
        else
        {
            if (isLeftJoystick)
            {
                Vector3 inputDir = Vector3.zero;
                inputDir.x = Input.GetAxis("Horizontal1");
                inputDir.y = Input.GetAxis("Vertical1");
                transform.position  = startPos + inputDir;  
            }
            else { /*manage second joystick here */ }
        }
	}
}

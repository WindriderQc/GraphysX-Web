using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

public class PointerUpdate : MonoBehaviour {

    public GameObject pointer;
    public Text uiText;
    public int DistanceRatio = 50;
    private Vector3 startPos;

    // Use this for initialization
    void Start () {
        startPos = transform.position;
    }
	
	// Update is called once per frame
	void Update () {
        Vector3 pos = Vector3.zero;
        pos.x = Input.GetAxis("Horizontal1"); 
        pos.y = Input.GetAxis("Vertical1");
        uiText.text = (pos.x*100).ToString() + "," + (pos.y*100).ToString();
        pos = pos * DistanceRatio;
        pointer.transform.position = startPos + pos;
        
    }
}

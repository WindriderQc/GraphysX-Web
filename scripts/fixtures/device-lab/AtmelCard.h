#pragma once

#define MAXIO 8

class CAtmelCard
{
public:
	CAtmelCard(void);
	~CAtmelCard(void);


	void SynchronizePCwithAtmel();
	bool IsAtmelCardConnected();

	struct STALARM
        {
        int iStartHours;
        int iStopHours;
        int iStartMins;
        int iStopMins;
        bool bEtatAlarm;
        };
	struct STAtmelIO
	{
	struct STALARM stAlarm;
	bool bEtatIO;
	}stAtmelIO[MAXIO];
};

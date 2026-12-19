import { useEffect, useState } from 'react';
import { useDiaryContext } from '../../hooks/useDiaryContext';
import './styles.css';
import { appSignals } from '../../classes/appSignals';
import { Button } from '../shared/Button';
import { GlobePicker } from '../GlobePicker';
// import { GlobePicker } from '../GlobePicker';

export const DiaryLocation = () => {
  const { currentDiary } = useDiaryContext();

  const [openMap, setOpenMap] = useState(false);

  const [coords, setCoords] = useState<
    { lng: string; lang: string } | undefined
  >(undefined);

  useEffect(() => {
    const fetchDate = async () => {
      try {
        if (!currentDiary) return;

        const location = await appSignals.getLocation(currentDiary.id);

        if (location) {
          setCoords({
            lng: location.lng.toString(),
            lang: location.lat.toString(),
          });
        }
      } catch (error) {
        console.log('error', error);
      }
    };

    fetchDate();
  }, [currentDiary]);

  const handleSaveDate = async (lng: number, lang: number) => {
    try {
      if (!currentDiary) return;

      await appSignals.saveLocation(
        currentDiary.id,
        lng.toString(),
        lang.toString(),
      );

      setCoords({ lng: lng.toString(), lang: lang.toString() });
    } catch (error) {
      console.log('error', error);
    }
  };

  const handleOpenMap = () => {
    setOpenMap((prev) => !prev);
  };

  return (
    <div className="diary_locaiton_main">
      <p>Set location</p>

      <div className="diary_locaiton_container">
        <div className="globe-picker-container">
          <Button
            className="diary_locaiton_container_btn"
            onClick={handleOpenMap}
          >
            Set
          </Button>
          {openMap && (
            <div className="globe-picker-map-container">
              <GlobePicker updateCoords={handleSaveDate} coords={coords} />
            </div>
          )}
        </div>

        {coords && (
          <div className="diary_locaiton_container_location">
            <p>lng: {coords.lng}</p>
            <p>lat: {coords.lang}</p>
          </div>
        )}
      </div>
    </div>
  );
};

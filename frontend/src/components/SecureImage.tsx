import React, { useEffect, useState } from 'react';
import api from '../api/api';

type Props = {
  apiPath: string;
  openable?: boolean;
  alt: string;
  className?: string;
};

const SecureImage: React.FC<Props> = ({
  apiPath,
  alt,
  className,
  openable,
}) => {
  const [imageSrc, setImageSrc] = useState<string>('');
  const [error, setError] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let objectUrl = '';
    setImageSrc('');
    setError(false);

    const loadImage = async () => {
      try {
        const response = await api.get(apiPath, { responseType: 'blob' });
        if (isMounted) {
          objectUrl = URL.createObjectURL(response.data);
          setImageSrc(objectUrl);
        }
      } catch (err) {
        if (isMounted) {
          setError(true);
        }
      }
    };

    loadImage();

    return () => {
      isMounted = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [apiPath]);

  if (error) {
    return (
      <div
        className={className}
        style={{
          backgroundColor: '#eee',
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        Error loading image
      </div>
    );
  }

  if (!imageSrc) {
    return (
      <div
        className={className}
        style={{
          backgroundColor: '#eee',
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        Loading...
      </div>
    );
  }

  const image = <img src={imageSrc} alt={alt} className={className} />;
  return openable ? (
    <a href={imageSrc} target="_blank" rel="noreferrer" title={alt}>
      {image}
    </a>
  ) : (
    image
  );
};

export default SecureImage;

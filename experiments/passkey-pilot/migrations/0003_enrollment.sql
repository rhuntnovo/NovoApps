CREATE TABLE enrollment (
  ticket TEXT PRIMARY KEY, handle TEXT NOT NULL UNIQUE, nickname TEXT NOT NULL,
  locale TEXT NOT NULL, country TEXT NOT NULL, expires INTEGER NOT NULL,
  issued INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE unfinished (address TEXT PRIMARY KEY, since INTEGER NOT NULL);
CREATE TRIGGER pending_user AFTER INSERT ON user WHEN NEW.email LIKE '%@pilot.invalid' BEGIN
  INSERT INTO unfinished VALUES(NEW.email,unixepoch());
END;
CREATE TRIGGER finish_user AFTER INSERT ON passkey BEGIN
  DELETE FROM unfinished WHERE address=(SELECT email FROM user WHERE id=NEW.userId);
END;
CREATE TABLE pilot_counts (event TEXT PRIMARY KEY, total INTEGER NOT NULL);
CREATE TRIGGER count_attempt AFTER INSERT ON enrollment BEGIN
  INSERT INTO pilot_counts SELECT 'country_'||NEW.country,1 WHERE NEW.country<>''
    ON CONFLICT(event) DO UPDATE SET total=total+1;
  INSERT INTO pilot_counts VALUES ('attempt',1) ON CONFLICT(event) DO UPDATE SET total=total+1;
END;
CREATE TRIGGER count_activation AFTER INSERT ON pilot_note BEGIN
  INSERT INTO pilot_counts VALUES ('activated',1) ON CONFLICT(event) DO UPDATE SET total=total+1;
END;

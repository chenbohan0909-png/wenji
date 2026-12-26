const invitation = new URLSearchParams(location.search).get("r");
if (/^\d{6}$/.test(invitation)) location.replace("/cat?r=" + invitation);

FROM python:3.14-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv/apps/backend
COPY apps/backend/requirements.lock .
RUN pip install --no-cache-dir -r requirements.lock && useradd --create-home forge
COPY apps/backend .
COPY restaurants/demo/seed.json /srv/restaurants/demo/seed.json
RUN mkdir -p media /srv/state && chown forge media /srv/state
USER forge
CMD ["sh","-ec","python manage.py migrate && python manage.py seed_demo --if-empty && exec python manage.py runserver 0.0.0.0:8000 --noreload"]
